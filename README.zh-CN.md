# PCB Reorder Desk · 贴装复单核对台

[![贴装复单核对台真实画面](docs/media/cover.png)](https://master-626.github.io/pcb-reorder-desk/)

[English](README.md) · [观看实录](https://master-626.github.io/pcb-reorder-desk/) · [下载离线包](https://github.com/Master-626/pcb-reorder-desk/releases/tag/v1.0.0)

复单前，把**已验收样板的 BOM/CPL** 与**本次 BOM/CPL** 按位号对齐。工具核对料号、封装、面别、位置和旋转；对齐未知、位号重复或缺表行时保留待核状态，而不是输出一份看似可直接投产的补丁。

1. 解压发行 ZIP，在解压目录执行 `node cli.mjs serve`，用浏览器打开终端显示的本机地址。需要 Node 22+；运行时不依赖 npm、云端或账号。
2. **Revision inputs** 导入四张表，明确填写两版的单位、底面观察方式、两个基准位号和独立检查点。只做不带缩放的刚体对齐。独立点超差、近乎共线、基准缺失都不能签核。
3. **Comparison** 同时显示正、反面中心点。点选位号查看双方来源行与差异。在原创 LED 样板里，D2 偏转 90°，R1 换料，U1 换面，C9 缺少候选坐标；写作 0° 与 360° 不视为差异。
4. 完成人工处置后在 **Handoff** 导出 CSV/JSON。关闭页面前请保存会话；它包含原始表，须按公司资料保管。原始 BOM/CPL 不被改写。新料号或新文件不能继承旧决定。

批量校核：`node cli.mjs demo case.json` 生成演练输入；`node cli.mjs audit case.json --out review.json` 导出证据。`--fail-on-findings` 下有差异或不能判定时退出码为 3。源码目录可运行 `npm test` 与 `python tools/package_smoke.py`。详见[架构](docs/architecture.md)、[真实 KiCad 导出复核](docs/export-check.md)和[需求及竞品说明](docs/research.md)。

图上是中心与角度，不是焊盘或封装模型；不推断引脚、电气正确性，也不代替打样复核。软件、原创样板与实录采用 MIT；所核实的第三方导出未再分发。开发使用了 AI 辅助。
