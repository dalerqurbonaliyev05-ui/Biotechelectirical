//! 2-bosqich: quvvatdagi pog'onali sakrashlarni topish (edge detection).
//! JS dagi `engine/events.js` ning aniq ko'chirmasi — natijalar bir xil bo'lishi testda tekshiriladi.
use crate::stat::median;

/// Bitta o'qish. `v` — kuchlanish, yo'q bo'lsa `None`.
#[derive(Clone, Copy, Debug)]
pub struct Sample {
    pub ms: f64,
    pub p: f64,
    pub v: Option<f64>,
}

/// Sakrash sozlamalari (`config.edges`).
#[derive(Clone, Copy, Debug)]
pub struct EdgeConfig {
    pub step_w: f64,
    pub step_rel: f64,
    pub settle_samples: usize,
    pub settle_rel: f64,
    pub settle_abs_w: f64,
    pub max_transient_s: f64,
}

impl Default for EdgeConfig {
    fn default() -> Self {
        Self { step_w: 80.0, step_rel: 0.03, settle_samples: 3, settle_rel: 0.045, settle_abs_w: 20.0, max_transient_s: 20.0 }
    }
}

/// Topilgan sakrash: qachon, qancha, ishga tushish cho'qqisi va kuchlanish.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Step {
    pub ms: f64,
    pub delta: f64,
    pub before: f64,
    pub after: f64,
    pub peak_w: f64,
    pub start_s: f64,
    pub v_before: Option<f64>,
    pub v_after: Option<f64>,
}

fn settled_at(samples: &[Sample], from: usize, c: &EdgeConfig) -> Option<usize> {
    let mut j = from;
    while j + c.settle_samples <= samples.len() {
        let (mut lo, mut hi) = (f64::INFINITY, f64::NEG_INFINITY);
        for s in &samples[j..j + c.settle_samples] {
            lo = lo.min(s.p);
            hi = hi.max(s.p);
        }
        if hi - lo <= c.settle_abs_w.max(c.settle_rel * lo) {
            return Some(j);
        }
        if (samples[j].ms - samples[from].ms) / 1000.0 >= c.max_transient_s {
            return Some(j);
        }
        j += 1;
    }
    None // ma'lumot oxiri: sakrash hali tasdiqlanmagan
}

/// Bo'shliqsiz ketma-ket bo'lak ichidagi sakrashlar.
pub fn detect_steps(samples: &[Sample], c: &EdgeConfig) -> Vec<Step> {
    let mut steps = Vec::new();
    if samples.len() < c.settle_samples + 1 {
        return steps;
    }
    let mut level = samples[0].p;
    let mut i = 1;
    while i < samples.len() {
        let threshold = c.step_w.max(c.step_rel * level);
        if (samples[i].p - level).abs() < threshold {
            level += 0.2 * (samples[i].p - level); // shovqinni silliqlash
            i += 1;
            continue;
        }
        let Some(j) = settled_at(samples, i, c) else { break };
        let settled = &samples[j..(j + c.settle_samples).min(samples.len())];
        let after = median(&settled.iter().map(|s| s.p).collect::<Vec<_>>()).unwrap_or(level);
        let delta = after - level;
        if delta.abs() >= threshold {
            let peak = samples[i..j].iter().map(|s| s.p).fold(after, f64::max);
            let volts: Vec<f64> = settled.iter().filter_map(|s| s.v).collect();
            steps.push(Step {
                ms: samples[i].ms,
                delta,
                before: level,
                after,
                peak_w: if delta > 0.0 { delta.max(peak - level) } else { 0.0 },
                start_s: (samples[j].ms - samples[i].ms) / 1000.0,
                v_before: samples[i - 1].v,
                v_after: median(&volts),
            });
            level = after;
        }
        i = j.max(i + 1);
    }
    steps
}

#[cfg(test)]
mod tests {
    use super::*;

    fn s(ms: f64, p: f64) -> Sample {
        Sample { ms, p, v: Some(220.0) }
    }

    #[test]
    fn muzlatkich_yoqildi_va_ochdi() {
        // 5 s oraliq: 50 W fon, kompressor +120 W (cho'qqi 600 W), keyin o'chadi
        let mut p = vec![50.0; 10];
        p.extend([600.0, 175.0, 170.0, 172.0, 171.0, 170.0, 170.0, 170.0]);
        p.extend([50.0; 8]);
        let xs: Vec<Sample> = p.iter().enumerate().map(|(k, &w)| s(k as f64 * 5000.0, w)).collect();
        let st = detect_steps(&xs, &EdgeConfig::default());
        assert_eq!(st.len(), 2);
        assert!(st[0].delta > 100.0 && st[0].peak_w >= 540.0);
        assert!(st[1].delta < -100.0 && st[1].peak_w == 0.0);
    }

    #[test]
    fn shovqin_sakrash_emas() {
        let xs: Vec<Sample> = (0..50).map(|k| s(k as f64 * 5000.0, 1000.0 + if k % 2 == 0 { 15.0 } else { -15.0 })).collect();
        assert!(detect_steps(&xs, &EdgeConfig::default()).is_empty());
    }
}
