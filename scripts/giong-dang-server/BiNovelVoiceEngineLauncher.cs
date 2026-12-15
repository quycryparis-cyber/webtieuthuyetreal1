// ============================================================================
// BI NOVEL STUDIO — TRAM DOC GIONG DANG CHAY NEN WINDOWS (0-.BAT · 0 CUA SO DEN)
// (scripts/giong-dang-server/BiNovelVoiceEngineLauncher.cs)
// Biên dịch: C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe
//   /target:winexe /optimize+ /r:System.Windows.Forms.dll /r:System.Drawing.dll
// ============================================================================
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

namespace BiNovelVoiceEngine
{
    internal static class Program
    {
        private const string MutexName = "Global\\BiNovelVoiceEngine_Tray_7865_v241";
        private const string AppRunName = "BiNovelVoiceEngine";
        private const string StudioUrl = "https://quycryparis-cyber.github.io/webtieuthuyetreal1/";
        private const string HealthUrl = "http://127.0.0.1:7865/health";

        private static string AiHome
        {
            get
            {
                string env = Environment.GetEnvironmentVariable("GIONGDANG_AI_HOME");
                if (!string.IsNullOrWhiteSpace(env)) return env;
                return Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "GiongDangLocalAI"
                );
            }
        }

        [STAThread]
        private static void Main(string[] args)
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            Directory.CreateDirectory(AiHome);
            string srvDst = Path.Combine(AiHome, "server");
            Directory.CreateDirectory(srvDst);

            // Tự sao chép bản thân & mã nguồn server/ đi kèm (nếu mở từ thư mục giải nén) vào %LOCALAPPDATA%\GiongDangLocalAI
            string exePath = Process.GetCurrentProcess().MainModule.FileName;
            string exeDir = Path.GetDirectoryName(exePath) ?? AiHome;
            string installedExe = Path.Combine(AiHome, "BiNovelVoiceEngine.exe");
            SyncBundledFilesIfPresent(exeDir, exePath, installedExe, srvDst);

            // Đăng ký giao thức giongdang://start trỏ thẳng vào BiNovelVoiceEngine.exe (thay thế hoàn toàn .bat!)
            RegisterProtocolHandler(File.Exists(installedExe) ? installedExe : exePath);

            bool createdNew;
            using (Mutex mutex = new Mutex(true, MutexName, out createdNew))
            {
                if (!createdNew)
                {
                    // Đã có tiến trình khay hệ thống chạy sẵn — nếu cổng 7865 khỏe thì thoát êm ngay!
                    if (IsHealthOk(1500))
                    {
                        return;
                    }
                }

                // Tự bật khởi động cùng Windows lần đầu nếu chưa thiết lập
                EnsureAutoStartInitialized(File.Exists(installedExe) ? installedExe : exePath);

                Application.Run(new TrayHostContext(AiHome, srvDst, File.Exists(installedExe) ? installedExe : exePath));
            }
        }

        private static void SyncBundledFilesIfPresent(string exeDir, string exePath, string installedExe, string srvDst)
        {
            try
            {
                string bundledServer = Path.Combine(exeDir, "server");
                if (Directory.Exists(bundledServer) &&
                    !string.Equals(Path.GetFullPath(bundledServer).TrimEnd('\\'), Path.GetFullPath(srvDst).TrimEnd('\\'), StringComparison.OrdinalIgnoreCase))
                {
                    CopyDirectory(bundledServer, srvDst);
                }
                string bundledManifest = Path.Combine(exeDir, "voice_engine_manifest.json");
                if (File.Exists(bundledManifest))
                {
                    File.Copy(bundledManifest, Path.Combine(AiHome, "installed_manifest.json"), true);
                }
                if (!string.Equals(Path.GetFullPath(exePath), Path.GetFullPath(installedExe), StringComparison.OrdinalIgnoreCase))
                {
                    try { File.Copy(exePath, installedExe, true); } catch { }
                }
                File.WriteAllText(Path.Combine(AiHome, "server_dir.txt"), srvDst, Encoding.UTF8);
            }
            catch { }
        }

        private static void CopyDirectory(string sourceDir, string targetDir)
        {
            Directory.CreateDirectory(targetDir);
            foreach (string file in Directory.GetFiles(sourceDir))
            {
                string dst = Path.Combine(targetDir, Path.GetFileName(file));
                try { File.Copy(file, dst, true); } catch { }
            }
            foreach (string sub in Directory.GetDirectories(sourceDir))
            {
                string name = Path.GetFileName(sub);
                if (string.Equals(name, "__pycache__", StringComparison.OrdinalIgnoreCase)) continue;
                CopyDirectory(sub, Path.Combine(targetDir, name));
            }
        }

        internal static void RegisterProtocolHandler(string targetExe)
        {
            try
            {
                using (RegistryKey root = Registry.CurrentUser.CreateSubKey(@"Software\Classes\giongdang"))
                {
                    if (root != null)
                    {
                        root.SetValue("", "URL:Giong Dang Local AI Protocol");
                        root.SetValue("URL Protocol", "");
                    }
                }
                using (RegistryKey cmd = Registry.CurrentUser.CreateSubKey(@"Software\Classes\giongdang\shell\open\command"))
                {
                    if (cmd != null)
                    {
                        cmd.SetValue("", "\"" + targetExe + "\" \"%1\"");
                    }
                }
            }
            catch { }
        }

        internal static bool IsAutoStartEnabled()
        {
            try
            {
                using (RegistryKey rk = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Run", false))
                {
                    return rk != null && rk.GetValue(AppRunName) != null;
                }
            }
            catch { return false; }
        }

        internal static void SetAutoStart(bool enable, string targetExe)
        {
            try
            {
                using (RegistryKey rk = Registry.CurrentUser.CreateSubKey(@"Software\Microsoft\Windows\CurrentVersion\Run"))
                {
                    if (rk == null) return;
                    if (enable) rk.SetValue(AppRunName, "\"" + targetExe + "\"");
                    else rk.DeleteValue(AppRunName, false);
                }
            }
            catch { }
        }

        private static void EnsureAutoStartInitialized(string targetExe)
        {
            string marker = Path.Combine(AiHome, ".autostart_initialized");
            if (!File.Exists(marker))
            {
                SetAutoStart(true, targetExe);
                try { File.WriteAllText(marker, "1", Encoding.UTF8); } catch { }
            }
        }

        internal static bool IsHealthOk(int timeoutMs)
        {
            try
            {
                HttpWebRequest req = (HttpWebRequest)WebRequest.Create(HealthUrl);
                req.Method = "GET";
                req.Timeout = timeoutMs;
                req.ReadWriteTimeout = timeoutMs;
                using (HttpWebResponse resp = (HttpWebResponse)req.GetResponse())
                {
                    return resp.StatusCode == HttpStatusCode.OK;
                }
            }
            catch
            {
                return false;
            }
        }
    }

    internal sealed class TrayHostContext : ApplicationContext
    {
        private readonly string _aiHome;
        private readonly string _srvDir;
        private readonly string _exePath;
        private readonly NotifyIcon _trayIcon;
        private readonly ToolStripMenuItem _statusItem;
        private readonly ToolStripMenuItem _autoStartItem;
        private Process _pyProcess;
        private volatile bool _exiting;

        public TrayHostContext(string aiHome, string srvDir, string exePath)
        {
            _aiHome = aiHome;
            _srvDir = srvDir;
            _exePath = exePath;

            ContextMenuStrip menu = new ContextMenuStrip();
            _statusItem = new ToolStripMenuItem("Trạng thái: Đang khởi động Trạm Giọng Đăng...");
            _statusItem.Enabled = false;
            menu.Items.Add(_statusItem);
            menu.Items.Add(new ToolStripSeparator());

            ToolStripMenuItem openWebItem = new ToolStripMenuItem("Mở Bi Novel Studio");
            openWebItem.Click += (s, e) => { try { Process.Start("https://quycryparis-cyber.github.io/webtieuthuyetreal1/"); } catch { } };
            menu.Items.Add(openWebItem);

            ToolStripMenuItem restartItem = new ToolStripMenuItem("Khởi động lại Trạm Giọng Đăng");
            restartItem.Click += (s, e) => RestartServerAsync();
            menu.Items.Add(restartItem);

            _autoStartItem = new ToolStripMenuItem("Tự bật cùng Windows");
            _autoStartItem.CheckOnClick = true;
            _autoStartItem.Checked = Program.IsAutoStartEnabled();
            _autoStartItem.Click += (s, e) => Program.SetAutoStart(_autoStartItem.Checked, _exePath);
            menu.Items.Add(_autoStartItem);

            ToolStripMenuItem openLogItem = new ToolStripMenuItem("Mở nhật ký (server.log)");
            openLogItem.Click += (s, e) =>
            {
                string logP = Path.Combine(_aiHome, "server.log");
                if (File.Exists(logP)) { try { Process.Start("notepad.exe", logP); } catch { } }
            };
            menu.Items.Add(openLogItem);

            menu.Items.Add(new ToolStripSeparator());
            ToolStripMenuItem exitItem = new ToolStripMenuItem("Thoát Trạm Giọng Đăng");
            exitItem.Click += (s, e) => ExitCleanly();
            menu.Items.Add(exitItem);

            _trayIcon = new NotifyIcon
            {
                Icon = SystemIcons.Application,
                Text = "Bi Novel Studio — Trạm Giọng Đăng",
                ContextMenuStrip = menu,
                Visible = true
            };

            StartServerAsync();
        }

        private void UpdateStatus(string text)
        {
            try
            {
                if (_trayIcon.ContextMenuStrip != null && _trayIcon.ContextMenuStrip.InvokeRequired)
                {
                    _trayIcon.ContextMenuStrip.BeginInvoke((Action)(() =>
                    {
                        _statusItem.Text = text;
                        _trayIcon.Text = text.Length > 62 ? text.Substring(0, 62) : text;
                    }));
                }
                else
                {
                    _statusItem.Text = text;
                    _trayIcon.Text = text.Length > 62 ? text.Substring(0, 62) : text;
                }
            }
            catch { }
        }

        private void StartServerAsync()
        {
            Thread t = new Thread(() =>
            {
                try
                {
                    if (Program.IsHealthOk(1500))
                    {
                        UpdateStatus("Trạm Giọng Đăng đang chạy (127.0.0.1:7865)");
                        return;
                    }

                    string venvPyW = Path.Combine(_aiHome, ".venv", "Scripts", "pythonw.exe");
                    string venvPy = Path.Combine(_aiHome, ".venv", "Scripts", "python.exe");
                    string serverPy = Path.Combine(_srvDir, "server.py");

                    if (!File.Exists(venvPy))
                    {
                        UpdateStatus("Đang thiết lập môi trường AI lần đầu...");
                        bool installed = EnsureVenvInstalled();
                        if (!installed || !File.Exists(venvPy))
                        {
                            UpdateStatus("Chưa có Python 3.10-3.12 — vui lòng cài Python 3.12");
                            MessageBox.Show(
                                "Chưa tìm thấy Python 3.10–3.12 trên máy. Hãy cài Python 3.12 từ python.org (tick Add to PATH) rồi mở lại BiNovelVoiceEngine.exe.",
                                "Bi Novel Studio — Trạm Giọng Đăng",
                                MessageBoxButtons.OK,
                                MessageBoxIcon.Warning
                            );
                            return;
                        }
                    }

                    if (!File.Exists(serverPy))
                    {
                        UpdateStatus("Thiếu tệp server.py trong GiongDangLocalAI\\server");
                        return;
                    }

                    KillPort7865Listeners();

                    string logPath = Path.Combine(_aiHome, "server.log");
                    string runner = File.Exists(venvPy) ? venvPy : venvPyW;
                    ProcessStartInfo psi = new ProcessStartInfo
                    {
                        FileName = runner,
                        Arguments = "-u \"" + serverPy + "\"",
                        WorkingDirectory = _srvDir,
                        UseShellExecute = false,
                        CreateNoWindow = true,
                        WindowStyle = ProcessWindowStyle.Hidden,
                        RedirectStandardOutput = true,
                        RedirectStandardError = true,
                        StandardOutputEncoding = Encoding.UTF8,
                        StandardErrorEncoding = Encoding.UTF8
                    };
                    psi.EnvironmentVariables["PYTHONUTF8"] = "1";
                    psi.EnvironmentVariables["PYTHONIOENCODING"] = "utf-8";
                    psi.EnvironmentVariables["GIONGDANG_AI_HOME"] = _aiHome;

                    _pyProcess = new Process { StartInfo = psi, EnableRaisingEvents = true };
                    StreamWriter logWriter = new StreamWriter(logPath, false, Encoding.UTF8) { AutoFlush = true };
                    _pyProcess.OutputDataReceived += (s, ev) => { if (ev.Data != null) { try { logWriter.WriteLine(ev.Data); } catch { } } };
                    _pyProcess.ErrorDataReceived += (s, ev) => { if (ev.Data != null) { try { logWriter.WriteLine(ev.Data); } catch { } } };
                    _pyProcess.Start();
                    _pyProcess.BeginOutputReadLine();
                    _pyProcess.BeginErrorReadLine();

                    for (int i = 0; i < 40 && !_exiting; i++)
                    {
                        if (Program.IsHealthOk(1000))
                        {
                            UpdateStatus("Trạm Giọng Đăng đang chạy (127.0.0.1:7865)");
                            return;
                        }
                        Thread.Sleep(500);
                    }
                    UpdateStatus("Trạm Giọng Đăng đang nạp trọng số (cổng 7865)...");
                }
                catch (Exception ex)
                {
                    UpdateStatus("Lỗi khởi chạy: " + ex.Message);
                }
            });
            t.IsBackground = true;
            t.Start();
        }

        private bool EnsureVenvInstalled()
        {
            string pyCmd = FindSystemPython();
            if (string.IsNullOrEmpty(pyCmd)) return false;

            string venvDir = Path.Combine(_aiHome, ".venv");
            RunHidden(pyCmd, (pyCmd == "py" ? "-3.12 " : "") + "-m venv \"" + venvDir + "\"", _aiHome);
            string venvPy = Path.Combine(venvDir, "Scripts", "python.exe");
            if (!File.Exists(venvPy)) return false;

            string setupPy = Path.Combine(_srvDir, "setup_env.py");
            if (File.Exists(setupPy))
            {
                RunHidden(venvPy, "-u \"" + setupPy + "\" --install-full-27gb", _srvDir);
            }
            return File.Exists(venvPy);
        }

        private static string FindSystemPython()
        {
            string[] candidates = { "py", "python" };
            foreach (string cmd in candidates)
            {
                try
                {
                    string args = cmd == "py"
                        ? "-3.12 -c \"import sys; assert sys.version_info >= (3,10)\""
                        : "-c \"import sys; assert (3,10) <= sys.version_info < (3,13)\"";
                    if (RunHidden(cmd, args, Environment.CurrentDirectory) == 0) return cmd;
                }
                catch { }
            }
            return "";
        }

        private static int RunHidden(string fileName, string args, string workDir)
        {
            try
            {
                ProcessStartInfo psi = new ProcessStartInfo
                {
                    FileName = fileName,
                    Arguments = args,
                    WorkingDirectory = workDir,
                    UseShellExecute = false,
                    CreateNoWindow = true,
                    WindowStyle = ProcessWindowStyle.Hidden
                };
                psi.EnvironmentVariables["PYTHONUTF8"] = "1";
                psi.EnvironmentVariables["PYTHONIOENCODING"] = "utf-8";
                using (Process p = Process.Start(psi))
                {
                    if (p == null) return -1;
                    p.WaitForExit();
                    return p.ExitCode;
                }
            }
            catch
            {
                return -1;
            }
        }

        private void KillPort7865Listeners()
        {
            try
            {
                RunHidden("powershell.exe",
                    "-NoProfile -NonInteractive -Command \"$c = Get-NetTCPConnection -LocalPort 7865 -State Listen -ErrorAction SilentlyContinue; foreach ($x in $c) { Stop-Process -Id $x.OwningProcess -Force -ErrorAction SilentlyContinue }\"",
                    _aiHome);
            }
            catch { }
        }

        private void RestartServerAsync()
        {
            try
            {
                if (_pyProcess != null && !_pyProcess.HasExited) _pyProcess.Kill();
            }
            catch { }
            KillPort7865Listeners();
            UpdateStatus("Đang khởi động lại Trạm Giọng Đăng...");
            StartServerAsync();
        }

        private void ExitCleanly()
        {
            _exiting = true;
            try
            {
                if (_pyProcess != null && !_pyProcess.HasExited) _pyProcess.Kill();
            }
            catch { }
            KillPort7865Listeners();
            _trayIcon.Visible = false;
            _trayIcon.Dispose();
            ExitThread();
        }
    }
}
