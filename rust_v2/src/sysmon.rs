use std::mem::size_of;
use windows::Win32::Foundation::FILETIME;
use windows::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};
use windows::Win32::System::Threading::GetSystemTimes;

#[derive(Default)]
pub struct CpuMonitor {
    prev_idle: u64,
    prev_kernel: u64,
    prev_user: u64,
    initialized: bool,
}

fn ft_to_u64(ft: FILETIME) -> u64 {
    ((ft.dwHighDateTime as u64) << 32) | (ft.dwLowDateTime as u64)
}

impl CpuMonitor {
    pub fn sample(&mut self) -> (u32, u32, u32) {
        let cpu = self.sample_cpu();
        let (ram_pct, ram_gb) = sample_ram();
        (cpu, ram_pct, ram_gb)
    }

    fn sample_cpu(&mut self) -> u32 {
        unsafe {
            let mut idle = FILETIME::default();
            let mut kernel = FILETIME::default();
            let mut user = FILETIME::default();
            if GetSystemTimes(Some(&mut idle), Some(&mut kernel), Some(&mut user)).is_err() {
                return 0;
            }
            let i = ft_to_u64(idle);
            let k = ft_to_u64(kernel);
            let u = ft_to_u64(user);

            if !self.initialized {
                self.prev_idle = i;
                self.prev_kernel = k;
                self.prev_user = u;
                self.initialized = true;
                return 0;
            }

            let di = i.saturating_sub(self.prev_idle);
            let dk = k.saturating_sub(self.prev_kernel);
            let du = u.saturating_sub(self.prev_user);
            self.prev_idle = i;
            self.prev_kernel = k;
            self.prev_user = u;

            let total = dk + du;
            if total == 0 {
                return 0;
            }
            let busy = total.saturating_sub(di);
            ((busy * 100) / total).min(100) as u32
        }
    }
}

fn sample_ram() -> (u32, u32) {
    unsafe {
        let mut mem = MEMORYSTATUSEX {
            dwLength: size_of::<MEMORYSTATUSEX>() as u32,
            ..Default::default()
        };
        if GlobalMemoryStatusEx(&mut mem).is_ok() {
            let used_gb = ((mem.ullTotalPhys - mem.ullAvailPhys) as f64 / (1024.0 * 1024.0 * 1024.0)).round() as u32;
            return (mem.dwMemoryLoad, used_gb);
        }
        (0, 0)
    }
}
