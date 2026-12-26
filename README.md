# 拾题 ShiTi

拾题是一款离线刷题工具。用表格导入题目、手动录题，或通过 Edge 扩展整理已完成的学习通试卷。可以按分组练习、随机抽题、模拟测试、背诵简答题，也可以复习错题、收藏和笔记。

[**下载拾题 3.1 完整包**](https://github.com/Amokron/ShiTi/releases/download/v3.1.0/ShiTi-3.1.0.zip) · [安卓 APK](https://github.com/Amokron/ShiTi/releases/download/v3.1.0/ShiTi-3.1.0.apk) · [版本说明与校验值](https://github.com/Amokron/ShiTi/releases/tag/v3.1.0) · [GPL-3.0-only](LICENSE)

**首次安装不带题库。** 日常练习、导入和查看已有解析都不需要模型或 AI 账号。安装包不含模型权重。使用过拾题的设备会沿用已有记录。

![拾题空题库首页](docs/start.png)

## 开始练习

| 使用方式 | 打开位置 | 功能 |
| --- | --- | --- |
| Windows x64 | 解压完整包，运行 `Windows/拾题.exe`，保留 lib 目录 | 离线练习、Edge 导入、可选 AI 解析、局域网同步 |
| Android 8.0 及以上 | 安装发行页的 APK 或包内的 `Android/拾题.apk` | 离线练习，与 Windows 在同一局域网配对 |
| 浏览器 | 解压后打开 `拾题.html` | 离线练习，数据保存在当前浏览器，与应用版相互独立 |

Windows 版需要 [WebView2 运行时](https://developer.microsoft.com/microsoft-edge/webview2/)。安卓端使用系统 WebView。GitHub 的 Code → Download ZIP 提供源码，直接使用请从 [Releases](https://github.com/Amokron/ShiTi/releases) 下载成品。

1. 在首页点击「手动录题」，或打开随包的「题库导入模板.csv」。保留表头，每行一道题。
2. 选择题连续填写 2 至 8 个选项，答案填写 A、AC 等字母。简答题留空选项，答案用 `|` 分条。保存为 UTF-8 CSV，或从 Excel 复制表格。
3. 点「导入题目」，填写科目名，选文件或粘贴表格，预览后确认。回首页选择练习方式。

要同步手机和电脑，请在同一局域网内同时打开两端应用。先在手机打开「设备同步」，再把配对码粘贴到自己的电脑。配对会合并全部科目和学习记录，请先备份并妥善保管配对码。

## 给新题生成本地解析（可选）

1. 在 Windows 电脑上按默认路径[安装 Ollama](https://ollama.com/download/windows)。
2. 运行 `本地解析/准备模型.exe`，输入 **Y** 后回车。工具从[魔搭社区 Qwen 官方仓库](https://modelscope.cn/models/Qwen/Qwen3-4B-GGUF)下载约 2.50 GB 的 Qwen3-4B Q4_K_M 权重并核对 SHA-256。仅在确认后下载。已有离线包时，把其中的 `models` 文件夹合并到 `本地解析`，再运行工具校验即可。
3. 按下方步骤连接 Edge 助手。勾选「自动补充解析与记忆点」，点「导入拾题」。有待解析题目时，拾题会启动独立的 Ollama 实例。首次加载需要时间，请保持助手标签页和应用开启。
4. 在「题库」中点「详解」查看。原题先入库，AI 随后补充解析，不改变评分答案。中断后重新导入同科目同批题目可续补。生成结果请对照教材核实。

本地模型服务使用 127.0.0.1 的 19638 端口，专用标签为 `shiti-qwen3:4b`。手机通过同步接收生成好的解析，无需安装 Ollama。下载中断、手动导入和服务排查见[本地解析说明](本地解析/本地解析说明.txt)。

## Edge 导入

1. 将 `Windows`、`Edge扩展`、`本地解析` 保持在同一层级。退出旧版拾题，运行 `Windows/连接Edge.exe`，再打开拾题。
2. 在 `edge://extensions/` 打开开发人员模式，加载已解压的 `Edge扩展` 目录。打开已完成且有权查看的试卷详情，点击扩展图标。核对科目、题干、正确答案和冲突项后导入。图片与复杂公式需要人工核对。
3. 扩展优先通过原生消息连接，备用连接使用 127.0.0.1 的 19639 端口。若需移动程序，先退出拾题并运行原位置的断开工具，再从新位置连接并重新加载扩展。

## 从源码构建

以下命令在本目录下运行。构建过程使用本地工具，不读取个人题库。脚本不包含应用签名私钥。

### 网页

使用 Python 3.10 或更高版本，不需要额外软件包。

```powershell
python -X utf8 .\工程\web\build.py
```

生成 `工程/web/index.html`，可以直接打开或另存为单文件。Windows 和 Android 也嵌入这份页面，修改网页代码后先执行这一步。

### Windows

在 64 位 Windows 上使用 PowerShell 7、系统 .NET Framework 4.x 编译器和 [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。构建依赖 [Microsoft.Web.WebView2 1.0.2903.40](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.2903.40)。脚本默认读取用户 NuGet 缓存。若手动解压该版本 nupkg，将环境变量 `SHITI_WEBVIEW2_SDK` 指向包含 `lib` 和 `runtimes` 的解压目录。

```powershell
pwsh -NoProfile -File .\工程\windows\build.ps1 -Test
pwsh -NoProfile -File .\工程\qa\ai\build.ps1
```

第一条生成 `Windows/拾题.exe`、连接工具和桥接程序，并使用独立目录测试启动、备份及重启读取。第二条生成模型准备工具和本地解析启停工具。分发 Windows 成品时请保留整个 lib 目录及其中的第三方许可文件。

### Android

使用 Windows、JDK 17 或更高版本、Android SDK Platform 35 与 Build Tools 35.0.0。指定 `JAVA_HOME` 和 `ANDROID_SDK_ROOT`（或 `ANDROID_HOME`）。其他兼容的 Build Tools 版本可通过 `BUILD_TOOLS_VERSION` 指定。

```powershell
python -X utf8 .\工程\android\build.py
```

生成经过 zipalign 对齐的未签名文件 `工程/android/build/aligned.apk`。自行构建时请用自己的密钥签名，示例使用 Android SDK 工具，密码由工具交互询问。

```powershell
$tools = Join-Path $env:ANDROID_SDK_ROOT 'build-tools\35.0.0'
& "$tools\apksigner.bat" sign --ks "密钥库的完整路径" --out .\拾题.apk .\工程\android\build\aligned.apk
& "$tools\apksigner.bat" verify --verbose .\拾题.apk
```

自签版本不能直接覆盖签名不同的应用。请保管好密钥与备份。

## 验证

| 检查项 | 命令 |
| --- | --- |
| 页面空库与首题导入 | `python -X utf8 工程/qa/check_web.py`，需要 Python Playwright 及其 Chromium 浏览器 |
| 试卷文本解析 | `node 工程/qa/parser/test_text.js`，使用合成的解析用例 |
| Windows 导入桥 | 先运行 `pwsh -NoProfile -File 工程/windows/build.ps1 -ImportQA`，再运行 `python -X utf8 工程/windows/test_bridge.py --real` |
| 本机同步传输 | `python -X utf8 工程/windows/transport_test.py`，需要 Python cryptography，使用本机回环端口 45837 |

## 数据与打包

- 从「学习设置」导出 JSON 备份。恢复会替换数据，追加题目请使用「导入题目」。清除浏览器数据或卸载应用前请导出备份。
- 扩展清单的 key 为固定扩展 ID 的公钥。运行连接工具生成的 link.json、原生主机配置、用户档案、签名材料及备份均不属于源码。
- 提交前检查 Git 文件清单。运行过的目录可能包含本机配对信息，应从干净副本分发。模型权重和第三方运行时请单独准备。
- 第三方组件保留各自许可。WebView2 文件的许可与声明随成品放在 Windows/lib，Qwen 模型许可位于 本地解析/Qwen-LICENSE.txt。

## 许可证

Copyright © 2026 Amokron。拾题自有代码按 [GNU 通用公共许可证第 3 版](LICENSE) 授权，**仅限第 3 版（GPL-3.0-only）**。详见 [NOTICE](NOTICE)。第三方组件按各自条款提供。用户导入的题目、笔记及个人备份不属于本项目发布的内容。
