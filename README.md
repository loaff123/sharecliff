# Sharecliff

[Explore budgets online · 在线体验](https://loaff123.github.io/sharecliff/)

At €70,668, a pocket park and planter seats receive €52,100. At €70,669, a street garden replaces the seats and total spending falls by €4,500. Both decisions use the same ballots.

Sharecliff helps a community budget facilitator answer *where could we lose a funded project if the budget goes up?* It maps **every integer budget** in a range under the approval, cost-utility Method of Equal Shares. Pick a loss, compare the first round where the decisions diverge, then follow the money down to individual payments by approval group. A single-budget calculator needs repeated runs for this question. A coarse grid can skip a reversal entirely.

The opening example is a **counterfactual** using six of 60 Amsterdam Centrum projects from 2022. The actual process used a different rule and budget. The projection preserves 10,081 ballot counts, including people who chose none of these six. The results say nothing about how people would vote on a shorter ballot.

## Try it offline

Use Node 22.12+ with no packages. Run `node cli.mjs` from this directory.

```text
Amsterdam Centrum 2022 · six-project counterfactual
10081 ballots | 14 funded sets in sequence | 6 loss boundaries
70668 Pocket parks + Planter seats | spent 52100
70669 Pocket parks + Street garden | spent 47600
```

For the interface, run `python3 -m http.server 8080 --bind 127.0.0.1` here and open [the local app](http://127.0.0.1:8080/). Use a modern browser with JSON modules, BigInt and module workers. Select a budget, press the slider arrow keys for single steps or use the loss menu. **Focus on change** narrows the chart. Thin intervals may be smaller than a pixel. The interval list and exported proof give exact boundaries. In **One-unit reversal**, inspect 128, 129 and 130.

**Edit model** creates a custom scenario. **Import** accepts either a model or a checked report. **Export proof** saves your model, cursor, funded intervals and verification pieces. Project names and group counts are included. Use anonymous aggregates, avoid small identifiable groups and review files before sharing. Calculation happens in your browser. Refresh clears edits.

```sh
node cli.mjs --json > example.json
node cli.mjs --check example.json
node cli.mjs --point example.json 70669
node cli.mjs --input amsterdam.json > custom.json
```

Replace the last input with a UTF-8 JSON file like this one.

```json
{"lo":0,"hi":60,"projects":[{"name":"Trees","cost":15},{"name":"Seats","cost":20}],"groups":[{"count":4,"approve":[0,1]},{"count":2,"approve":[1]},{"count":1,"approve":[]}]}
```

- Budgets are inclusive, from 0 to 1 billion. Enter 1–16 projects with distinct trimmed names up to 50 UTF-16 units and positive costs up to 1 billion. Use the same whole unit throughout.
- Supply 1–512 groups with positive counts totalling at most one million. Each list holds distinct zero-based project indices. Empty ballots count towards the initial split.
- Use plain unsigned integers and only the fields shown. Files must be at most 8 MiB. Malformed reports, incomplete coverage and unsupported workloads fail explicitly.
- Each person gets an equal initial share. The largest effective vote total wins each round. Ties prefer lower cost, then more initial approvals, then earlier input position. Choose and record your order beforehand. No completion step spends the surplus. This is a sensitivity study of one rule variant.

## Reproduce

```sh
python3 -m venv .venv
PYTHON=.venv/bin/python sh tests/run.sh
# Optional browser checks with an existing Chromium executable
npm ci --ignore-scripts --no-audit --no-fund
CHROMIUM=/usr/bin/chromium node tests/browser.cjs
# Copy only the static app to a new directory
sh tests/static.sh preview
```

Use Python 3.10+ for the standard-library reference. The intentionally broken ballot prints `Cannot complete: ballot` during a successful run. See [release gates](ACCEPTANCE.md), [technical report, data and limitations](REPORT.md) and [measurements](results.json). MIT covers the original software. The aggregate example uses [Pabulib](https://pabulib.org/preview/Netherlands_Amsterdam_2022_Centrum.pb), Faliszewski et al., [Participatory Budgeting: Data, Tools, and Analysis](https://www.ijcai.org/proceedings/2023/0297.pdf), IJCAI 2023.

## 简体中文

在同一组选票下，预算从 70,668 欧元增至 70,669 欧元时，街角花园取代花箱座椅，实际分配额反而减少 4,500 欧元。Sharecliff 为社区预算讨论找出每一处这样的落选边界。可以并排查看首次出现分歧的轮次、有效票数和各组选民的精确付款额。等距抽样可能漏掉只持续一个预算单位的变化。

默认案例只保留阿姆斯特丹市中心 2022 年 60 个项目中的 6 个，汇总 10,081 张选票，保留未支持这六项的人数。这里按平等份额法模拟，实际规则和预算不同，结果不代表官方决策。选项减少也可能改变投票行为。

- 用 Node 22.12 或更新版本运行 `node cli.mjs` 即可离线复现。按上方命令启动本地网页，点击“简中”，从落选菜单跳转。选择“一单位逆转”，依次比较 128、129、130。图中极窄的区间请以列表和导出文件为准。
- “编辑模型”生成独立案例。“导入”接受模型或证明文件。“导出证明”包含名称、分组人数、预算位置和区间证明。请只使用匿名汇总数据。计算在浏览器内完成，刷新会清除修改。用 `node cli.mjs --check example.json` 验证导出结果。
- 输入格式见上方 JSON。预算含两端，范围为 0 到 10 亿。项目 1 至 16 个，成本为正整数且不超过 10 亿。组合 1 至 512 组，每组至少一人，总人数不超过一百万。项目从 0 编号，同一张票不能重复选择。空选票也参与平分预算。
- 只分配一次初始份额。每轮有效票数最高者入选，同票依次优先成本低、原始赞成票多、输入靠前的项目。请事先确定顺序。剩余资金不另行补足。超过计算上限会明确停止。证明只验证给定输入下的运算。
- 按上方复现步骤运行独立分数算法、穷举、负对照和可选浏览器测试。算法、实测、资料出处与许可范围见[技术报告](REPORT.md)。原创软件采用 MIT 许可。
