use super::*;

fn font(cjk: bool) -> FontTables {
    if cjk {
        FontTables {
            em: 256,
            hhea: (220, -36, 36),
            typo: (220, -36, 36),
            win: (220, 36),
            use_typo: false,
            cjk: true,
        }
    } else {
        FontTables {
            em: 2048,
            hhea: (1825, -443, 87),
            typo: (1420, -442, 307),
            win: (1825, 443),
            use_typo: false,
            cjk: false,
        }
    }
}

#[test]
fn matches_native_word_mac_baselines_without_scaling_latin_fonts() {
    let rows: serde_json::Value = serde_json::from_str(include_str!(
        "../../../test/fixtures/wordMacLineMetrics.json"
    ))
    .unwrap();
    for row in rows.as_array().unwrap() {
        let label = row["fontSize"].as_str().unwrap();
        let size: f64 = label.split_whitespace().last().unwrap().parse().unwrap();
        let cjk = label.starts_with("FangSong");
        let em = font(cjk).single_line().unwrap();
        let predicted = em * size * row["factor"].as_f64().unwrap();
        let measured = row["pitchPt"].as_f64().unwrap();
        assert!(
            (predicted - measured).abs() < if cjk { 0.25 } else { 0.1 },
            "{label}: {predicted} vs {measured}"
        );
    }
    assert!(font(false).single_line().unwrap() < 1.2);
}

#[test]
fn cjk_rule_uses_gap_free_hhea_for_all_faces_and_preserves_latin_metrics() {
    for (em, a, d, gap) in [
        (256, 220, -36, 36),
        (2048, 2167, -536, 0),
        (2048, 1659, -475, 0),
        (2048, 1802, -455, 1024),
    ] {
        let mut table = FontTables {
            em,
            hhea: (a, d, gap),
            typo: (100, -100, 500),
            win: (2017, 619),
            use_typo: false,
            cjk: true,
        };
        let expected = (f64::from(a) - f64::from(d)) / f64::from(em) * 1.3;
        assert!((table.single_line().unwrap() - expected).abs() < 1e-9);
        table.hhea.2 = 2000;
        table.use_typo = true;
        assert!((table.single_line().unwrap() - expected).abs() < 1e-9);
    }
    assert!((font(false).single_line().unwrap() - 1.14990234375).abs() < 1e-9);
}

#[test]
fn common_rule_matches_all_native_word_cjk_probes_without_family_coefficients() {
    let rows: serde_json::Value = serde_json::from_str(include_str!(
        "../../../test/fixtures/wordMacCjkLineMetrics.json"
    ))
    .unwrap();
    for row in rows.as_array().unwrap() {
        let family = row["font"].as_str().unwrap();
        let integer = |key: &str| row[key].as_f64().unwrap() as i16;
        let table = FontTables {
            em: integer("unitsPerEm") as u16,
            hhea: (
                integer("hheaAscender"),
                integer("hheaDescender"),
                integer("hheaLineGap"),
            ),
            typo: (0, 0, 0),
            win: (
                integer("hheaAscender") as u16,
                -integer("hheaDescender") as u16,
            ),
            use_typo: false,
            cjk: family != "Times New Roman",
        };
        let predicted = table.single_line().unwrap()
            * row["sizePt"].as_f64().unwrap()
            * row["multiple"].as_f64().unwrap();
        assert!(
            (predicted - row["wordPitchPt"].as_f64().unwrap()).abs() < 0.25,
            "{family}: {predicted} vs {}",
            row["wordPitchPt"]
        );
    }
}

#[test]
fn rejects_paths_unbounded_requests_and_invalid_tables() {
    for names in [
        vec![],
        vec!["a".into(); 3],
        vec!["/etc/passwd".into()],
        vec!["../font".into()],
        vec!["x".repeat(129)],
    ] {
        assert!(validate_families(&names).is_err());
    }
    assert!(validate_families(&["FangSong".into(), "Times New Roman".into()]).is_ok());
    assert!(FontTables::parse(&[], &[], &[]).is_err());
    assert!(FontTables::parse(&[0; 54], &[0; 36], &[0; 86]).is_err());
    let mut head = [0; 54];
    head[18..20].copy_from_slice(&2048u16.to_be_bytes());
    let mut os2 = [0; 86];
    os2[0..2].copy_from_slice(&1u16.to_be_bytes());
    os2[78..82].copy_from_slice(&(1u32 << 18).to_be_bytes());
    let table = FontTables::parse(&head, &[0; 36], &os2).unwrap();
    assert!(table.cjk);
    assert!(table.single_line().is_err());
}

#[test]
fn wire_contract_uses_camel_case_for_all_variant_fields() {
    let value = FontMetricOutcome::Resolved {
        requested_family: "Times New Roman".into(),
        family: "Times New Roman".into(),
        post_script_name: "TimesNewRomanPSMT".into(),
        single_line_em: 1.15,
        source: "fontTables",
        cjk_adjusted: false,
    };
    let json = serde_json::to_string(&value).unwrap();
    for field in [
        "requestedFamily",
        "postScriptName",
        "singleLineEm",
        "cjkAdjusted",
    ] {
        assert!(json.contains(field));
    }
    assert!(!json.contains("single_line_em"));
    assert!(serde_json::to_string(&FontMetricOutcome::Unavailable {
        requested_family: "missing".into(),
        reason: "not found".into()
    })
    .unwrap()
    .contains("requestedFamily"));
}

#[cfg(any(target_os = "macos", windows))]
#[test]
fn resolves_installed_fonts_and_never_substitutes_a_missing_family() {
    let known = resolve("Times New Roman");
    match known {
        FontMetricOutcome::Resolved {
            single_line_em,
            cjk_adjusted,
            ..
        } => {
            assert!((single_line_em - 1.15).abs() < 0.02);
            assert!(!cjk_adjusted);
        }
        other => panic!("{other:?}"),
    }
    assert!(matches!(
        resolve("OMD nonexistent font for metrics regression"),
        FontMetricOutcome::Unavailable { .. }
    ));
}

#[test]
fn predicts_word_mac_holdout_sizes_without_refitting() {
    let rows: serde_json::Value = serde_json::from_str(include_str!(
        "../../../test/fixtures/wordMacLineMetricsHoldout.json"
    ))
    .unwrap();
    for row in rows.as_array().unwrap() {
        let label = row["fontSize"].as_str().unwrap();
        let size: f64 = label.split_whitespace().last().unwrap().parse().unwrap();
        let cjk = label.starts_with("FangSong");
        let ratio = font(cjk).single_line().unwrap();
        let predicted = ratio * size * row["factor"].as_f64().unwrap();
        assert!(
            (predicted - row["pitchPt"].as_f64().unwrap()).abs() < if cjk { 0.25 } else { 0.1 },
            "{label}: {predicted}"
        );
    }
}

#[cfg(any(target_os = "macos", windows))]
#[test]
#[ignore = "requires locally installed FangSong and Times New Roman faces"]
fn installed_calibration_fonts_resolve_to_verified_metrics() {
    for (name, expected, source) in [
        ("FangSong", 1.3, "fontTables"),
        ("Times New Roman", 1.149_902_343_75, "fontTables"),
    ] {
        let outcome = resolve_cached(name);
        println!("{}", serde_json::to_string(&outcome).unwrap());
        match outcome {
            FontMetricOutcome::Resolved {
                single_line_em,
                source: actual,
                ..
            } => {
                assert!((single_line_em - expected).abs() < 1e-8);
                assert_eq!(actual, source);
            }
            missing => panic!("{missing:?}"),
        }
    }
}

#[cfg(windows)]
#[test]
#[ignore = "requires the Simplified Chinese supplemental font families"]
fn windows_word_calibration_matches_english_and_localized_family_names() {
    for (english, localized) in [("FangSong", "仿宋"), ("SimSun", "宋体"), ("SimHei", "黑体")]
    {
        for name in [english, localized] {
            let metric = resolve_cached(name);
            println!("{}", serde_json::to_string(&metric).unwrap());
            match metric {
                FontMetricOutcome::Resolved {
                    family,
                    single_line_em,
                    cjk_adjusted,
                    ..
                } => {
                    assert_eq!(family, english);
                    assert!(cjk_adjusted);
                    for (size, pitches) in [
                        (12.0, [15.563, 23.343, 31.133]),
                        (14.0, [18.153, 27.233, 36.313]),
                        (15.0, [19.453, 29.183, 38.913]),
                    ] {
                        for (factor, pitch) in [1.0, 1.5, 2.0].into_iter().zip(pitches) {
                            assert!((single_line_em * size * factor - pitch).abs() < 0.1);
                        }
                    }
                }
                other => panic!("{other:?}"),
            }
        }
    }
}

#[cfg(not(any(target_os = "macos", windows)))]
#[test]
fn unavailable_host_keeps_requested_family_and_explicit_reason() {
    assert!(matches!(
        resolve_cached("Example"),
        FontMetricOutcome::Unavailable { requested_family, reason }
            if requested_family == "Example" && !reason.is_empty()
    ));
}
