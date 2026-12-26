> **维护地址已变更。** [查看新版源码和文档](https://github.com/duyuuu2159/duyu-offline/blob/main/apps/stackgarden/README.zh-CN.md) · 本仓库保留原有版本与提交记录。

# StackGarden · 采样记录对比

[English](README.md) · MIT · 无运行依赖

在本机比较两组 CPU 采样或折叠调用栈。两次采样总数不同时，直接比次数容易看错；这里把每一条完整调用路径换算成各自的占比。解压源码后双击 [index.html](index.html)，或用命令行生成内嵌你自己数据的独立 HTML。

![中文版：查看画面合成环节的调用变化](docs/desktop-zh.png)

**指定启动语言。** 复盘性能变化时，打开中文界面核对完整调用路径。链接不会传送采样文件，也不会翻译原始函数名。 在浏览器地址栏给文件名加 `?lang=zh-CN`（例如 `stackgarden.html?lang=zh-CN`）或 `?lang=en`。不带参数时沿用原来的选择方式，打开后仍可切换。

## 一分钟看懂示例

示例是一组模拟的渲染任务。第一遍 `blendTile` 是 640 / 8,000，占 8%；第二遍是 2,760 / 12,000，占 23%。两者相差 **+15 个百分点**。点击 `paint`，可以看到它连同子调用一起上升了 19 个百分点。搜索 `sample`，对比不同分支中三个同名函数，不会混到一起。

- 点击 A、B 选择文件、拖放文件或粘贴折叠栈。两个输入都通过检查才会替换当前图。点击「打开工程」可重载之前的 JSON。
- 按 `/` 搜索帧名；遇到同名栈帧时，用 `path:renderer;paint;raster;composite;blendTile` 按调用路径片段筛选。它会在完整路径中查找这段文本，不区分大小写。按 Esc 清空关键词或回到上级；用 Tab 和 Enter 选择并聚焦栈帧。太窄的分支可从下方列表找到。也可上下翻转或交换 A、B。
- 「仅自身」只计采样停止的栈帧，「含子调用」同时计入后代。点击列头按占比、绝对变化、上升或下降排序。
- 导出静态 SVG、带 BOM 的 UTF-8 CSV 或可重开的 JSON 工程。导出包含完整对比，不受搜索、缩放影响。浏览器不自动保存。

## 命令行 · Node.js 20+

无需先安装依赖。每次使用新的输出文件名；省略 `-o` 时写入标准输出。成功返回 0，参数、输入或输出错误返回 2。安装本地 npm 包后，命令名为 `stackgarden`。

```sh
node tools/report.cjs examples/baseline.folded examples/revised.folded --lang zh -o 对比.html
node tools/report.cjs examples/baseline.folded examples/revised.folded --format json -o 工程.json
node tools/report.cjs 工程.json --lang zh --format svg -o 图表.svg
node tools/report.cjs 工程.json --format csv -o 路径.csv
node tools/inline.cjs 便携版.html
```

也可对仓库自带的小程序进行真实采样：

```sh
node --cpu-prof --cpu-prof-name=first.cpuprofile tools/render-demo.cjs
node --cpu-prof --cpu-prof-name=second.cpuprofile tools/render-demo.cjs --extra
node tools/report.cjs first.cpuprofile second.cpuprofile --lang zh -o 实际采样.html
```

第二遍增加一道计算。每次结果随负载、硬件和运行时而变化，示例不能用于比较机器性能。

## 解释与限制

- 折叠栈格式：UTF-8，每行从根到叶，帧名间用分号，空白后接正十进制整数，例如 `main;draw;tint 36`。忽略空行，移除每个名称两端的空格，重复路径相加。帧名可以含空格，但不能含分号。不支持注释、转义、表头、小数权重。
- CPU 格式：`nodes` 通过正整数 ID 和 children 组成一棵树，每个节点含 `callFrame.functionName`，`samples` 存节点 ID。按出现次数统计，不按时间加权。函数名后附文件名及可用的行、列号（从 1 开始）。CPU 标签的 % 和 ; 分别转成 %25 和 %3B。不保存原始文件、ID、时序或源 URL 的目录、查询、片段。同一函数换行可能被视为不同路径，同一路径中的相同标签会合并。
- 宽度是两次含子调用占比的平均值。父帧下没有子帧覆盖的区域表示自身采样。颜色表示 B − A，以 0、±2、±5、±10 个百分点为分界。缩放不改变全组分母。小于 1.5 像素的帧不画出，但保留计数和 CSV。
- 采样占比不是程序耗时、延迟分位数或显著性检验。请先对齐工作负载与采样方法，并查看空闲和垃圾回收的影响。不提供源码映射或时段过滤。
- 每份输入限 8 MiB、75,000 条记录（最多 75,001 个物理行）、每行去除两端空白后 4,096 字符、每帧 320 字符、128 层、折叠计数累计十亿。CPU 输入最多 24,000 个节点、150 万个采样，转换出的文本也需符合上述限制。合并后最多 24,000 个节点，不含虚拟根。
- 工程保存完整折叠栈和标签，不保存当前视图。**分享前需人工检查名称及调用路径中的私人信息。** CSV 会给可能解释为表格公式的文本加前置单引号；需要无损重开时使用 JSON。

## 开发与复核

`npm test` 复核解析、随机树的计数守恒、导出、CLI 与真实 Node 采样。`npm run portable` 在 dist 下创建单文件。浏览器测试单独运行：让 Node 能找到 `playwright-core`，设置 `BROWSER_EXE` 指向本机 Chromium 系浏览器，按需设置 `STUDIO_PATH` 指向单文件，再运行 `npm run test:browser`。最后用 Python 3.10+ 执行 `python tests/check_outputs.py .qa/browser` 独立重建计数。若用 `QA_OUT` 指定输出目录，请一并修改 Python 参数。

增加文件格式时，欢迎附最小模拟样本、错误样本以及总量守恒断言。请勿提交私人记录和生成物。详见 [LICENSE](LICENSE)。
