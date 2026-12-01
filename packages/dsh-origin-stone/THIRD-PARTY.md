# Third-party notices · dsh-origin-stone

本模块代码为 MIT。

## Saira 字体

- 附带的 `lib/licenses/Saira-OFL.txt` 是 Saira 字体的 SIL Open Font License 1.1 文本。
- 该许可文本随仓库保留，供使用或再发布相关字形时对照；当前仓库不包含字体二进制。

## 模型参考价快照

- `lib/data/model-prices.json` 的模型报价取自 [models.dev](https://github.com/anomalyco/models.dev) 的公开目录，
  随包提供 `lib/data/MODELS-DEV-LICENSE.txt`。
- 随包 USD/CNY 参考汇率由欧洲中央银行 2026-11-06 的两条欧元参考汇率推算，原始观测值、计算方式与来源见 `lib/data/README.md`。
  用户在客户端请求刷新时，ExchangeRate-API 返回的汇率保存在本机，并在界面中显示来源。
- `lib/data/deepseek-price-templates.json` 按文件中标注的 DeepSeek 官方报价与国务院公布的节假日日期整理。
  这些快照只用于「源石用量」的等值估算。
- 这些数字会随供应商调价而过期，代码在缺失模型时保持「未知」而不是猜一个价格。
