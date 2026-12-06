#![no_std]

use core::panic::PanicInfo;
use core::ptr::addr_of_mut;

#[panic_handler]
fn panic(_info: &PanicInfo) -> ! {
    loop {}
}

// 4 MiB aligned scratch memory shared between host TS and WASM kernels
const SCRATCH_BYTES: usize = 4 * 1024 * 1024;

#[repr(align(16))]
struct AlignedScratch([u8; SCRATCH_BYTES]);

static mut SCRATCH: AlignedScratch = AlignedScratch([0; SCRATCH_BYTES]);

#[no_mangle]
pub extern "C" fn get_scratch_ptr() -> usize {
    addr_of_mut!(SCRATCH) as usize
}

#[no_mangle]
pub extern "C" fn get_scratch_len() -> usize {
    SCRATCH_BYTES
}

#[no_mangle]
pub extern "C" fn pressure_jacobi_step(
    p_off: usize,
    div_off: usize,
    solid_off: usize,
    w: i32,
    h: i32,
    iters: i32,
) {
    if w <= 2 || h <= 2 || iters <= 0 {
        return;
    }
    let base = unsafe { addr_of_mut!(SCRATCH) as *mut u8 };
    let p = unsafe { base.add(p_off) as *mut f32 };
    let div = unsafe { base.add(div_off) as *const f32 };
    let solid = unsafe { base.add(solid_off) as *const u8 };
    let wu = w as isize;

    for _ in 0..iters {
        for y in 1..(h - 1) {
            let row = (y as isize) * wu;
            for x in 1..(w - 1) {
                let i = row + (x as isize);
                unsafe {
                    if *solid.offset(i) != 0 {
                        continue;
                    }
                    let sum = *p.offset(i - 1)
                        + *p.offset(i + 1)
                        + *p.offset(i - wu)
                        + *p.offset(i + wu);
                    *p.offset(i) = (*div.offset(i) + sum) * 0.25 * 0.992;
                }
            }
        }
    }
}

#[no_mangle]
pub extern "C" fn diffuse_temp_chunk(
    temp_off: usize,
    cond_off: usize,
    spec_off: usize,
    mat_off: usize,
    w: i32,
    h: i32,
    min_x: i32,
    min_y: i32,
    max_x: i32,
    max_y: i32,
) {
    if w <= 2 || h <= 2 {
        return;
    }
    let base = unsafe { addr_of_mut!(SCRATCH) as *mut u8 };
    let temp = unsafe { base.add(temp_off) as *mut f32 };
    let cond = unsafe { base.add(cond_off) as *const f32 };
    let spec = unsafe { base.add(spec_off) as *const f32 };
    let mat = unsafe { base.add(mat_off) as *const u16 };

    let x0 = if min_x < 1 { 1 } else { min_x };
    let y0 = if min_y < 1 { 1 } else { min_y };
    let x1 = if max_x >= w - 1 { w - 2 } else { max_x };
    let y1 = if max_y >= h - 1 { h - 2 } else { max_y };
    let wu = w as isize;

    for y in y0..=y1 {
        let row = (y as isize) * wu;
        for x in x0..=x1 {
            let idx = row + (x as isize);
            unsafe {
                let m = *mat.offset(idx) as usize;
                let cur_t = *temp.offset(idx);
                let k_self = *cond.offset(m as isize);
                let c_self = *spec.offset(m as isize);
                let mut flux = 0.0f32;

                // Right neighbor (pairwise symmetric update so active chunk pass is fast & conservative)
                let ri = idx + 1;
                let rm = *mat.offset(ri) as usize;
                let kr = {
                    let kn = *cond.offset(rm as isize);
                    if k_self < kn { k_self } else { if kn == 0.0 { 0.04 } else { kn } }
                };
                let dt_r = (*temp.offset(ri) - cur_t) * kr * 0.22;
                flux += dt_r;
                let cs_r = *spec.offset(rm as isize);
                *temp.offset(ri) -= dt_r / (if cs_r > 0.2 { cs_r } else { 0.2 });

                // Down neighbor
                let di = idx + wu;
                let dm = *mat.offset(di) as usize;
                let kd = {
                    let kn = *cond.offset(dm as isize);
                    if k_self < kn { k_self } else { if kn == 0.0 { 0.04 } else { kn } }
                };
                let dt_d = (*temp.offset(di) - cur_t) * kd * 0.22;
                flux += dt_d;
                let cs_d = *spec.offset(dm as isize);
                *temp.offset(di) -= dt_d / (if cs_d > 0.2 { cs_d } else { 0.2 });

                *temp.offset(idx) = cur_t + flux / (if c_self > 0.2 { c_self } else { 0.2 });
            }
        }
    }
}
