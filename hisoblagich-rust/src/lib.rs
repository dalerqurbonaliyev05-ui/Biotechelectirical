//! Hisoblagich anomaliyalari dvigatelining hisob yadrosi.
//!
//! Eng ko'p takrorlanadigan hisoblar (sakrashlarni topish, robust statistika, xavf bali) Rust'da yozilgan
//! va WebAssembly'ga yig'iladi: Cloudflare Worker va brauzer bitta `.wasm` faylni ishlatadi.
//! Mantiq JS dvigateli (`hisoblagich/engine/`) bilan bir xil: `tests/hisoblagich/wasm.test.mjs`
//! ikkalasini bir xil ma'lumotda solishtiradi.
//!
//! WASM interfeysi ataylab oddiy C ABI: tashqi kutubxona yo'q, xotira JS tomonidan `hm_alloc` bilan olinadi.

pub mod events;
pub mod risk;
pub mod stat;

pub use events::{detect_steps, EdgeConfig, Sample, Step};
pub use risk::{anomaly_risk, level_of, quiet_risk, Deviation, Level, RiskConfig};

/// Bitta sakrash natijasidagi son maydonlari: ms, delta, before, after, peakW, startS, vBefore, vAfter.
pub const STEP_FIELDS: usize = 8;

// ---------- WASM eksportlari (C ABI) ----------

/// `n` ta f64 uchun xotira ajratadi. JS bu manzilga yozadi va `hm_free` bilan qaytaradi.
#[no_mangle]
pub extern "C" fn hm_alloc(n: usize) -> *mut f64 {
    let mut v = vec![0.0f64; n.max(1)];
    let p = v.as_mut_ptr();
    std::mem::forget(v);
    p
}

/// # Safety
/// `ptr` va `n` aynan `hm_alloc(n)` qaytargan juftlik bo'lishi kerak.
#[no_mangle]
pub unsafe extern "C" fn hm_free(ptr: *mut f64, n: usize) {
    drop(Vec::from_raw_parts(ptr, n.max(1), n.max(1)));
}

/// Sakrashlarni topadi.
///
/// Kirish: `input` — `n` ta o'qish, har biri 3 ta f64: `[ms, p, v]` (`v` yo'q bo'lsa NaN).
/// `cfg` — 6 ta f64: stepW, stepRel, settleSamples, settleRel, settleAbsW, maxTransientS.
/// Chiqish: `out` ga har sakrash uchun `STEP_FIELDS` ta son (yo'q qiymat — NaN), ko'pi bilan `max_steps` ta.
/// Qaytaradi: topilgan sakrashlar soni (sig'magani ham hisoblanadi).
///
/// # Safety
/// Ko'rsatkichlar `hm_alloc` bilan olingan va o'lchamlari to'g'ri bo'lishi kerak.
#[no_mangle]
pub unsafe extern "C" fn hm_detect_steps(input: *const f64, n: usize, cfg: *const f64, out: *mut f64, max_steps: usize) -> usize {
    let raw = std::slice::from_raw_parts(input, n * 3);
    let cfg = std::slice::from_raw_parts(cfg, 6);
    let samples: Vec<Sample> = raw
        .chunks_exact(3)
        .map(|r| Sample { ms: r[0], p: r[1], v: if r[2].is_nan() { None } else { Some(r[2]) } })
        .collect();
    let config = EdgeConfig {
        step_w: cfg[0],
        step_rel: cfg[1],
        settle_samples: cfg[2] as usize,
        settle_rel: cfg[3],
        settle_abs_w: cfg[4],
        max_transient_s: cfg[5],
    };
    let steps = detect_steps(&samples, &config);
    let out = std::slice::from_raw_parts_mut(out, max_steps * STEP_FIELDS);
    for (k, s) in steps.iter().take(max_steps).enumerate() {
        let f = [s.ms, s.delta, s.before, s.after, s.peak_w, s.start_s, s.v_before.unwrap_or(f64::NAN), s.v_after.unwrap_or(f64::NAN)];
        out[k * STEP_FIELDS..(k + 1) * STEP_FIELDS].copy_from_slice(&f);
    }
    steps.len()
}

/// Median (`n` ta f64). Bo'sh bo'lsa NaN.
///
/// # Safety
/// `ptr` `n` ta f64 ga ishora qilishi kerak.
#[no_mangle]
pub unsafe extern "C" fn hm_median(ptr: *const f64, n: usize) -> f64 {
    stat::median(std::slice::from_raw_parts(ptr, n)).unwrap_or(f64::NAN)
}

/// MAD (`n` ta f64). Bo'sh bo'lsa NaN.
///
/// # Safety
/// `ptr` `n` ta f64 ga ishora qilishi kerak.
#[no_mangle]
pub unsafe extern "C" fn hm_mad(ptr: *const f64, n: usize) -> f64 {
    stat::mad(std::slice::from_raw_parts(ptr, n)).unwrap_or(f64::NAN)
}
