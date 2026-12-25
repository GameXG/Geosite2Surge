# Geosite2Surge

把 [v2fly/domain-list-community](https://github.com/v2fly/domain-list-community) 的 Geosite 列表转换为 Surge 规则集，并自动更新。

## 在线面板

**[打开 Geosite2Surge 面板 →](https://gamexg.github.io/Geosite2Surge/)**

面板收录全部 1,567 个规则集（126,153 条规则），支持：

- 搜索并按首字母浏览规则集
- 查看每个列表的规则内容、数量和类型分布
- 一键复制 Surge 规则集地址和 `RULE-SET` 配置
- 展示列表间的包含关系，支持浅色 / 深色主题
- 每 30 分钟跟随上游自动更新

> 原来的全量规则表格已由面板取代，不再在 README 中维护。

## 在 Surge 中使用

在面板中找到需要的列表并复制配置，或直接按下面的格式编写：

```ini
[Rule]
RULE-SET,https://raw.githubusercontent.com/GameXG/Geosite2Surge/refs/heads/main/data/google,PROXY
```

把末尾的 `PROXY` 换成你的策略名。规则集地址固定不变，内容会随上游自动更新。

所有转换后的规则文件保存在 [`data/`](data/) 目录，也可直接访问：

```text
https://raw.githubusercontent.com/GameXG/Geosite2Surge/refs/heads/main/data/<列表>
```

## 更新方式

- 上游数据：[v2fly/domain-list-community](https://github.com/v2fly/domain-list-community)
- GitHub Actions 每 30 分钟检查上游更新并重新转换
- 规则文件提交到 `data/`，静态面板重新生成并部署到 GitHub Pages

## 许可

- 转换脚本与面板代码：[MIT License](LICENSE)
- 规则数据来自上游项目，遵循其 MIT License
