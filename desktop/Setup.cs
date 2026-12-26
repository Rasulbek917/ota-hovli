// Windows o'rnatgichi: ichidagi app.zip'ni foydalanuvchi papkasiga yoyadi, yorliq yaratadi.
// Administrator huquqi kerak emas. build.py shu faylni Windows'ning o'z kompilyatori bilan yig'adi.
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

static class Setup
{
    const string Name = "Ota Hovli";

    [STAThread]
    static int Main(string[] args)
    {
        // /quiet: savolsiz; /dir=...: boshqa papkaga (sinov uchun, yorliq va ro'yxatsiz)
        bool quiet = false;
        string custom = null;
        foreach (var a in args)
        {
            if (a == "/quiet") quiet = true;
            else if (a.StartsWith("/dir=")) custom = a.Substring(5);
        }
        var dir = custom ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", Name);
        Application.EnableVisualStyles();
        if (!quiet && MessageBox.Show(Name + " o‘yini kompyuterga o‘rnatilsinmi?\n\n" + dir, Name, MessageBoxButtons.OKCancel, MessageBoxIcon.Question) != DialogResult.OK) return 1;

        Exception failed = null;
        var form = new Form { Text = Name, Width = 420, Height = 130, FormBorderStyle = FormBorderStyle.FixedDialog, MaximizeBox = false, MinimizeBox = false, ControlBox = false, StartPosition = FormStartPosition.CenterScreen };
        form.Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        var bar = new ProgressBar { Left = 20, Top = 46, Width = 365, Height = 20, Maximum = 1000 };
        form.Controls.Add(new Label { Left = 20, Top = 18, Width = 365, Text = "O‘rnatilmoqda…" });
        form.Controls.Add(bar);
        form.Shown += delegate
        {
            new Thread(delegate()
            {
                try { Extract(dir, p => form.BeginInvoke((Action)(() => bar.Value = p))); if (custom == null) Register(dir); }
                catch (Exception e) { failed = e; }
                form.BeginInvoke((Action)(() => form.Close()));
            }) { IsBackground = true }.Start();
        };
        if (quiet) { form.ShowInTaskbar = false; form.Opacity = 0; }
        Application.Run(form);

        if (failed != null)
        {
            if (!quiet) MessageBox.Show("O‘rnatib bo‘lmadi: " + failed.Message + "\n\nO‘yin ochiq bo‘lsa yopib, qayta urinib ko‘ring.", Name, MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 2;
        }
        if (!quiet && MessageBox.Show("O‘rnatildi. Ish stolida “" + Name + "” yorlig‘i paydo bo‘ldi.\n\nHozir ochilsinmi?", Name, MessageBoxButtons.YesNo, MessageBoxIcon.Information) == DialogResult.Yes)
            Process.Start(new ProcessStartInfo(Path.Combine(dir, Name + ".exe")) { WorkingDirectory = dir, UseShellExecute = true });
        return 0;
    }

    static void Extract(string dir, Action<int> progress)
    {
        var root = Path.GetFullPath(dir) + Path.DirectorySeparatorChar;
        using (var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("app.zip"))
        using (var zip = new ZipArchive(stream, ZipArchiveMode.Read))
        {
            int done = 0, shown = -1;
            foreach (var entry in zip.Entries)
            {
                var target = Path.GetFullPath(Path.Combine(root, entry.FullName));
                if (!target.StartsWith(root, StringComparison.OrdinalIgnoreCase)) throw new IOException("Noto‘g‘ri fayl yo‘li");
                if (entry.Name.Length > 0)
                {
                    Directory.CreateDirectory(Path.GetDirectoryName(target));
                    entry.ExtractToFile(target, true);
                }
                var now = ++done * 1000 / zip.Entries.Count;
                if (now != shown) progress(shown = now);
            }
        }
    }

    static void Register(string dir)
    {
        var exe = Path.Combine(dir, Name + ".exe");
        Shortcut(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), Name + ".lnk"), exe, dir);
        Shortcut(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), Name + ".lnk"), exe, dir);
        // "Ilovalar" ro'yxatida ko'rinadi va o'sha yerdan o'chiriladi
        using (var key = Registry.CurrentUser.CreateSubKey(@"Software\Microsoft\Windows\CurrentVersion\Uninstall\OtaHovli"))
        {
            key.SetValue("DisplayName", Name);
            key.SetValue("DisplayIcon", exe);
            key.SetValue("DisplayVersion", "1.0.0");
            key.SetValue("Publisher", Name);
            key.SetValue("InstallLocation", dir);
            key.SetValue("UninstallString", "\"" + Path.Combine(dir, "Ochirish.exe") + "\"");
            key.SetValue("NoModify", 1, RegistryValueKind.DWord);
            key.SetValue("NoRepair", 1, RegistryValueKind.DWord);
        }
    }

    static void Shortcut(string link, string target, string dir)
    {
        dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
        dynamic shortcut = shell.CreateShortcut(link);
        shortcut.TargetPath = target;
        shortcut.WorkingDirectory = dir;
        shortcut.IconLocation = target + ",0";
        shortcut.Save();
    }
}
