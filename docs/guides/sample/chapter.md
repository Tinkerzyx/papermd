---
chapters: true
chaptersDepth: 1
numberSections: false
tableTitle: 表
tblPrefix: 表
figureTitle: 图
figPrefix: 图
tableTemplate: '$$tableTitle$$$$i$$ $$t$$'
figureTemplate: '$$figureTitle$$$$i$$ $$t$$'
---

# 1 传感器示例 {#sec:one number=1}

## 1.1 测量方法

设采样值为 $x_i$，窗口长度为 $n$。用式 [-@eq:mean] 计算均值，结果见 [@tbl:samples] 和 [@fig:signal]。
这是手动换行后的正文。{++第一处待审阅文字++}

$$
\bar{x}=\frac{1}{n}\sum_{i=1}^{n}x_i\tag{1.1}\label{eq:mean}
$$

Table: 两组样本 {#tbl:samples}
| 通道 | 样本 | 参考 |
| :--- | :---: | ---: |
| A | $S_1^s$ | [-@eq:mean] |
| B | $x_2$ | 42.5~61.8% |

图像与上下文之间没有空白行。
![信号示意图](示例图.png){#fig:signal}
图像下方应直接显示本行正文。{++第二处待审阅文字++}

### 1.1.1 信号范围

第一组的覆盖率为 42.5~61.8%，第二组为 52~65%。显式下标 H~2~O 和上标 x^2^ 应保留。

#### 四级标题

这里可以测试大纲的远距离跳转。再看式 [-@eq:mean]。

##### 五级标题

末尾保留一条普通文献标注 [12]。

###### 六级标题

单独成行的公式不应带有首行缩进。
$x_i^2$

# 2 复核 {#sec:two number=2}

式 [-@eq:delta]、[@tbl:delta] 和 [@fig:repeat] 应在新章节独立编号。第一章的 [@fig:signal] 仍然指向原图。

$$
\Delta x=x_2-x_1\tag{2.1}\label{eq:delta}
$$

Table: 样本差值 {#tbl:delta}
| 序号 | 差值 |
| ---: | :---: |
| 1 | $\Delta x$ |

![复核示意图](示例图.png){#fig:repeat}
