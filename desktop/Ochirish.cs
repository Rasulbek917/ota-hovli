// O'yinni o'chirish: yorliqlar, ro'yxatdagi yozuv va o'zi turgan papka. Saqlangan o'yin qoladi.
using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;
using Microsoft.Win32;

static class Ochirish
{
    const string Name = "Ota Hovli";

    [STAThread]
    static void Main()
    {
        Application.EnableVisualStyles();
        var dir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd(Path.DirectorySeparatorChar);
        // boshqa joyga nusxalangan bo'lsa papkani o'chirib yubormaslik uchun tekshiriladi
        if (!File.Exists(Path.Combine(dir, Name + ".exe")) || !File.Exists(Path.Combine(dir, "resources", "app", "main.js"))) return;
        if (MessageBox.Show(Name + " o‘yini o‘chirilsinmi?\nSaqlangan o‘yiningiz qoladi.", Name, MessageBoxButtons.YesNo, MessageBoxIcon.Question) != DialogResult.Yes) return;
        if (Process.GetProcessesByName(Name).Length > 0)
        {
            MessageBox.Show("Avval o‘yinni yoping.", Name);
            return;
        }
        File.Delete(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), Name + ".lnk"));
        File.Delete(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), Name + ".lnk"));
        Registry.CurrentUser.DeleteSubKey(@"Software\Microsoft\Windows\CurrentVersion\Uninstall\OtaHovli", false);
        // ishlayotgan exe o'zini o'chira olmaydi: bir necha soniyadan keyin cmd o'chiradi
        Process.Start(new ProcessStartInfo("cmd.exe", "/c ping -n 3 127.0.0.1 >nul & rmdir /s /q \"" + dir + "\"")
        {
            CreateNoWindow = true, UseShellExecute = false, WorkingDirectory = Path.GetTempPath(),
        });
    }
}
