// llama-job.exe runs one child process inside a Windows Job Object with
// KILL_ON_JOB_CLOSE. The runner keeps this helper's stdin pipe open; when the
// runner exits or crashes, the pipe closes, the helper exits, and the kernel
// terminates the child (llama-server) so it cannot linger with VRAM/port 8080.
using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

internal static class LlamaJob
{
    private const uint JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE = 0x2000;
    private const int JobObjectExtendedLimitInformation = 9;

    [StructLayout(LayoutKind.Sequential)]
    private struct JOBOBJECT_BASIC_LIMIT_INFORMATION
    {
        public long PerProcessUserTimeLimit;
        public long PerJobUserTimeLimit;
        public uint LimitFlags;
        public UIntPtr MinimumWorkingSetSize;
        public UIntPtr MaximumWorkingSetSize;
        public uint ActiveProcessLimit;
        public UIntPtr Affinity;
        public uint PriorityClass;
        public uint SchedulingClass;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct IO_COUNTERS
    {
        public ulong ReadOperationCount;
        public ulong WriteOperationCount;
        public ulong OtherOperationCount;
        public ulong ReadTransferCount;
        public ulong WriteTransferCount;
        public ulong OtherTransferCount;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct JOBOBJECT_EXTENDED_LIMIT_INFORMATION
    {
        public JOBOBJECT_BASIC_LIMIT_INFORMATION BasicLimitInformation;
        public IO_COUNTERS IoInfo;
        public UIntPtr ProcessMemoryLimit;
        public UIntPtr JobMemoryLimit;
        public UIntPtr PeakProcessMemoryUsed;
        public UIntPtr PeakJobMemoryUsed;
    }

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern IntPtr CreateJobObject(IntPtr lpJobAttributes, string lpName);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool SetInformationJobObject(IntPtr hJob, int infoClass,
        ref JOBOBJECT_EXTENDED_LIMIT_INFORMATION info, uint length);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool AssignProcessToJobObject(IntPtr hJob, IntPtr hProcess);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool TerminateJobObject(IntPtr hJob, uint uExitCode);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool CloseHandle(IntPtr hObject);

    private static string QuoteArg(string arg)
    {
        if (arg.Length == 0) return "\"\"";
        bool needsQuotes = false;
        foreach (char c in arg)
        {
            if (c == ' ' || c == '\t' || c == '\n' || c == '\v' || c == '"')
            {
                needsQuotes = true;
                break;
            }
        }
        if (!needsQuotes) return arg;

        StringBuilder sb = new StringBuilder();
        sb.Append('"');
        int backslashes = 0;
        foreach (char c in arg)
        {
            if (c == '\\')
            {
                backslashes++;
            }
            else if (c == '"')
            {
                sb.Append('\\', backslashes * 2 + 1);
                sb.Append('"');
                backslashes = 0;
            }
            else
            {
                if (backslashes > 0)
                {
                    sb.Append('\\', backslashes);
                    backslashes = 0;
                }
                sb.Append(c);
            }
        }
        if (backslashes > 0) sb.Append('\\', backslashes * 2);
        sb.Append('"');
        return sb.ToString();
    }

    private static void Pump(Stream source, Stream target)
    {
        try
        {
            byte[] buffer = new byte[4096];
            int read;
            while ((read = source.Read(buffer, 0, buffer.Length)) > 0)
            {
                target.Write(buffer, 0, read);
                target.Flush();
            }
        }
        catch { }
    }

    private static int Fail(string message, int code)
    {
        try { Console.Error.WriteLine("llama-job: " + message); } catch { }
        return code;
    }

    private static int Main(string[] args)
    {
        if (args.Length < 1) return Fail("usage: llama-job.exe <program> [args...]", 2);

        IntPtr job = CreateJobObject(IntPtr.Zero, null);
        if (job == IntPtr.Zero) return Fail("CreateJobObject failed: " + Marshal.GetLastWin32Error(), 111);
        try
        {
            JOBOBJECT_EXTENDED_LIMIT_INFORMATION info = new JOBOBJECT_EXTENDED_LIMIT_INFORMATION();
            info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
            if (!SetInformationJobObject(job, JobObjectExtendedLimitInformation, ref info,
                (uint)Marshal.SizeOf(typeof(JOBOBJECT_EXTENDED_LIMIT_INFORMATION))))
                return Fail("SetInformationJobObject failed: " + Marshal.GetLastWin32Error(), 112);

            StringBuilder arguments = new StringBuilder();
            for (int i = 1; i < args.Length; i++)
            {
                if (arguments.Length > 0) arguments.Append(' ');
                arguments.Append(QuoteArg(args[i]));
            }

            ProcessStartInfo psi = new ProcessStartInfo(args[0], arguments.ToString());
            psi.UseShellExecute = false;
            psi.CreateNoWindow = true;
            psi.RedirectStandardInput = true;
            psi.RedirectStandardOutput = true;
            psi.RedirectStandardError = true;
            psi.WorkingDirectory = Environment.CurrentDirectory;

            Process child = new Process();
            child.StartInfo = psi;
            try
            {
                if (!child.Start()) return Fail("could not start " + args[0], 113);
            }
            catch (Exception ex)
            {
                return Fail("start failed: " + ex.Message, 113);
            }

            try
            {
                if (!AssignProcessToJobObject(job, child.Handle))
                {
                    int err = Marshal.GetLastWin32Error();
                    try { child.Kill(); } catch { }
                    return Fail("AssignProcessToJobObject failed: " + err, 114);
                }
            }
            catch (Exception ex)
            {
                try { child.Kill(); } catch { }
                return Fail("AssignProcessToJobObject failed: " + ex.Message, 114);
            }
            try { child.StandardInput.Close(); } catch { }

            Stream childOut = child.StandardOutput.BaseStream;
            Stream childErr = child.StandardError.BaseStream;
            Stream myOut = Console.OpenStandardOutput();
            Stream myErr = Console.OpenStandardError();
            Thread outPump = new Thread(delegate() { Pump(childOut, myOut); });
            Thread errPump = new Thread(delegate() { Pump(childErr, myErr); });
            outPump.IsBackground = true;
            errPump.IsBackground = true;
            outPump.Start();
            errPump.Start();

            // The runner owns the write end of our stdin pipe. When it exits
            // for any reason (including TerminateProcess), Read returns 0 and
            // the job is terminated by the kernel/job close.
            Stream stdin = Console.OpenStandardInput();
            Thread monitor = new Thread(delegate()
            {
                try
                {
                    byte[] buffer = new byte[64];
                    while (stdin.Read(buffer, 0, buffer.Length) > 0) { }
                }
                catch { }
                try { TerminateJobObject(job, 1); } catch { }
            });
            monitor.IsBackground = true;
            monitor.Start();

            child.WaitForExit();
            outPump.Join(1000);
            errPump.Join(1000);
            int code;
            try { code = child.ExitCode; } catch { code = 1; }
            return code;
        }
        finally
        {
            CloseHandle(job);
        }
    }
}
