// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2026 Amokron
using System;
using System.IO;
using System.Net;
using System.Security.Cryptography;
using System.Text;

internal static class PrepareModel {
    const string Hash = "7485fe6f11af29433bc51cab58009521f205840f5b4ae3a32fa7f92e8534fdf5";
    const string FileName = "Qwen3-4B-Q4_K_M.gguf";
    const long Size = 2497280256L;
    const string Source = "https://modelscope.cn/models/Qwen/Qwen3-4B-GGUF/resolve/master/" + FileName;
    static readonly string Root = AppDomain.CurrentDomain.BaseDirectory;
    static readonly string Destination = Path.Combine(Root, @"models\blobs\sha256-" + Hash);
    static readonly string Part = Path.Combine(Root, @"models\blobs\" + FileName + ".part");

    static void Check(string path) {
        Console.WriteLine("正在校验模型大小和 SHA-256，请稍候。");
        using (var file = File.OpenRead(path))
        using (var sha = SHA256.Create()) {
            if (file.Length == Size && BitConverter.ToString(sha.ComputeHash(file)).Replace("-", "").ToLowerInvariant() == Hash) return;
        }
        throw new IOException("校验失败。请核对并移走不完整或不匹配的文件后重试。\n" + path);
    }

    static void Download() {
        ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
        long offset = File.Exists(Part) ? new FileInfo(Part).Length : 0;
        if (offset >= Size) return; // The caller always verifies the complete file.
        var request = (HttpWebRequest)WebRequest.Create(Source);
        request.UserAgent = "ShiTi/3.1.0";
        request.Timeout = 45000;
        request.ReadWriteTimeout = 90000;
        if (offset > 0) request.AddRange(offset);
        using (var response = (HttpWebResponse)request.GetResponse()) {
            if (response.ResponseUri.Scheme != "https") throw new IOException("下载地址必须使用 HTTPS。");
            if (offset > 0 && (response.StatusCode != HttpStatusCode.PartialContent ||
                !(response.Headers["Content-Range"] ?? "").StartsWith("bytes " + offset + "-")))
                throw new IOException("服务器未接受续传。请移走 .part 文件后重试。");
            if (response.ContentLength >= 0 && response.ContentLength != Size - offset)
                throw new IOException("下载大小与预期不符，请改用手动下载。");
            using (var input = response.GetResponseStream())
            using (var output = new FileStream(Part, FileMode.Append, FileAccess.Write, FileShare.None)) {
                if (output.Length != offset) throw new IOException("临时文件已变化，请重试。");
                byte[] buffer = new byte[131072];
                int n, previous = -1;
                while ((n = input.Read(buffer, 0, buffer.Length)) != 0) {
                    offset += n;
                    if (offset > Size) throw new IOException("文件大小超出预期。");
                    output.Write(buffer, 0, n);
                    int percent = (int)(offset * 100 / Size);
                    if (percent != previous) Console.Write("\r下载进度  {0}%   ", percent);
                    previous = percent;
                }
                Console.WriteLine();
            }
        }
    }

    static int Run() {
        Console.WriteLine("拾题 3.1  ·  可选的本地 AI 解析\n");
        if (!File.Exists(Path.Combine(Root, @"models\manifests\registry.ollama.ai\library\shiti-qwen3\4b")) ||
            !File.Exists(Path.Combine(Root, @"models\blobs\sha256-418d4b029b65dd1bc22015a7780cec2fae7f316d0cc1e0d062c89f815e50b326")))
            throw new IOException("缺少配置。请将主包完整解压，保留本地解析目录结构。");
        if (File.Exists(Destination)) Check(Destination);
        else {
            string local = Path.Combine(Root, FileName);
            if (File.Exists(local) && !File.Exists(Part)) {
                Check(local);
                Console.WriteLine("正在导入同目录下的本地模型文件，原文件将保留。");
                File.Copy(local, Part, false);
            } else {
                Console.WriteLine("普通刷题或导入无需模型。只在生成新解析时需要，请同时安装 Ollama。");
                Console.WriteLine("将从魔搭社区的 Qwen 官方仓库下载约 2.50 GB。文件仅存放在本地解析目录。");
                Console.WriteLine("已收到可选离线包时，可直接将其中的 models 文件夹复制到本目录。");
                Console.Write("下载或续传请输入 Y 并按回车，直接回车取消。 ");
                if (!string.Equals((Console.ReadLine() ?? "").Trim(), "Y", StringComparison.OrdinalIgnoreCase)) {
                    Console.WriteLine("已取消。");
                    return 0;
                }
                Download();
            }
            Check(Part);
            File.Move(Part, Destination);
        }
        Console.WriteLine("模型文件已就绪，校验通过。");
        if (!File.Exists(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Programs\Ollama\ollama.exe")))
            Console.WriteLine("还需要安装 Ollama，请使用默认目录。https://ollama.com/download/windows");
        Console.WriteLine("在 Edge 导入助手中勾选「自动补充解析与记忆点」，导入有待解析的题目时会自动启动。");
        return 0;
    }

    static int Main() {
        Console.OutputEncoding = new UTF8Encoding(false);
        try { return Run(); }
        catch (Exception e) {
            Console.WriteLine("\n准备未完成。{0}\n可重试或按《本地解析说明》手动导入。", e.Message);
            return 1;
        } finally {
            if (!Console.IsInputRedirected) {
                Console.WriteLine("\n按回车键关闭。");
                Console.ReadLine();
            }
        }
    }
}
