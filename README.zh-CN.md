# PCB Reorder Desk · 贴装复单核对台

[![贴装复单核对台真实画面](docs/media/cover.png)](https://master-626.github.io/pcb-reorder-desk/)

[English](README.md) · [观看实录](https://master-626.github.io/pcb-reorder-desk/) · [下载离线包](https://github.com/Master-626/pcb-reorder-desk/releases/tag/v1.0.0)

复单前，把**已验收样板的 BOM/CPL** 与**本次 BOM/CPL** 按位号对齐。工具核对料号、封装、面别、位置和旋转；对齐未知、位号重复或缺表行时保留待核状态，而不是输出一份看似可直接投产的补丁。

## 本地使用

1. 解压发行 ZIP，在解压目录执行 `node cli.mjs serve`，用浏览器打开终端显示的本机地址。需要 Node 22+；运行时不依赖 npm、云端或账号。
2. **Revision inputs** 导入四张表，明确填写两版的单位、底面观察方式、两个基准位号和独立检查点。只做不带缩放的刚体对齐。独立点超差、近乎共线、基准缺失都不能签核。
3. **Comparison** 同时显示正、反面中心点。点选位号查看双方来源行与差异。在原创 LED 样板里，D2 偏转 90°，R1 换料，U1 换面，C9 缺少候选坐标；写作 0° 与 360° 不视为差异。
4. 完成人工处置后在 **Handoff** 导出 CSV/JSON。关闭页面前请保存会话；它包含原始表，须按公司资料保管。原始 BOM/CPL 不被改写。新料号或新文件不能继承旧决定。

需要自动选择空闲端口时运行 `node cli.mjs serve --port 0`。完整示例包含 5 项相同、4 项变更、1 项阻塞、1 项新增和 1 项移除。

## 批量校核与导出

```sh
node cli.mjs demo case.json
node cli.mjs audit case.json --out review.json
node cli.mjs audit case.json --format csv --out ledger.csv
node cli.mjs audit case.json --fail-on-findings
```

默认输出仍为完整 JSON，也可显式使用 `--format json`。新增 `--format csv` 导出与网页一致的完整台账，包括阻塞记录；输出格式不按扩展名猜测。CSV 使用 UTF-8 BOM、CRLF 行分隔、带引号的单元格和公式前缀防护，显示数值保留至多三位小数，`evidence_json` 列保留原始证据精度。CLI 的处置、复核人和备注列为空；网页导出包含当前人工处置。需要无损字段时使用 JSON。

不指定 `--out` 时输出到终端；指定时必须提供路径，且只创建新文件，不覆盖现有文件。`demo` 同样拒绝覆盖。`--out --fail-on-findings` 或空路径会以退出码 2 拒绝，且不写报告。`--ledger.csv` 等以 `--` 开头的普通文件名仍可使用；文件名恰好等于已知参数时，请加上 `./` 前缀。

| 退出码 | 含义 |
| --- | --- |
| `0` | 分析完成；未启用 `--fail-on-findings` 时，含差异也可返回 0，不代表生产放行。 |
| `2` | 输入、参数或文件读写错误。 |
| `3` | 启用 `--fail-on-findings` 后，存在变更、阻塞、新增、移除或配准失败；报告仍会输出。 |

## 输入约定

每版输入包含 UTF-8 BOM/CPL 文本和明确的 `unit`（`mm` / `in`）、`bottomView`（`top` / `bottom`）。CLI 也支持相对于 case JSON 的 `bomFile` / `cplFile`，同一张表不能同时提供内嵌文本与文件路径。BOM 标准列为 `ref,part,footprint`，CPL 为 `ref,x,y,side,angle`；兼容部分常用列别名。完整结构见[示例](examples/case.json)。

案例需填写两个独立 `anchors`、一个单独的 `checkpoint` 和毫米单位的 `tolerance`；可选 `angleTolerance` 以度为单位，默认 0.1。含 `?` / `*` 的占位位号不能作为基准点或检查点，否则整份报告阻塞；普通元件的占位位号只阻塞自身。缺表行或重复记录不被静默合并。详见[架构](docs/architecture.md)、[真实 KiCad 导出复核](docs/export-check.md)和[需求及竞品说明](docs/research.md)。

## 源码校验与打包

核心校验无需 `npm install`，使用 Node 22+：

```sh
npm run lint
npm test
```

直接命令分别为 `node tools/lint.mjs` 和 `node --test tests/*.test.mjs`。Lint 检查 JavaScript 语法及 JSON 解析；测试离线运行，仅本地服务测试使用回环地址。原有真实导出对照测试在未设置 `PCB_DESK_TWOMES_DIR` 时跳过，不联网获取资料，详见[导出复核说明](docs/export-check.md)。

打包使用 Python 3.10+，运行 `python tools/package_smoke.py` 后可用 `python tools/package.py` 生成发行包。烟雾检查验证两次打包逐字节一致，并解压执行案例校核。

每次 push 和 pull request 的 CI 在 Ubuntu / Windows、Node 22 下运行 lint、Node 测试及打包检查，不要求 Playwright。浏览器 QA 可在手动触发工作流时勾选 `run_browser`，或安装现有开发依赖后运行：

```sh
npm ci --ignore-scripts
npm run test:browser
```

该可选检查需要已安装 Chrome，可用 `CHROME_PATH` 指定其路径；应用运行和核心校验不依赖这一步。

图上是中心与角度，不是焊盘或封装模型；不推断引脚、电气正确性，也不代替打样复核。软件、原创样板与实录采用 MIT；所核实的第三方导出未再分发。开发使用了 AI 辅助。
