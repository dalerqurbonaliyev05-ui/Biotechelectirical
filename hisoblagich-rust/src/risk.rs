//! 7-bosqich: xavf bali (0–100) va darajalar. JS dagi `engine/risk.js` bilan bir xil.

#[derive(Clone, Copy, Debug)]
pub struct RiskConfig {
    pub yellow: f64,
    pub red: f64,
    pub anomaly_base: f64,
    pub magnitude_max: f64,
    pub persistence_per_day: f64,
    pub persistence_max: f64,
    pub trend: f64,
    pub multi_feature: f64,
    pub age: f64,
    pub old_age_years: f64,
}

impl Default for RiskConfig {
    fn default() -> Self {
        Self {
            yellow: 40.0, red: 70.0, anomaly_base: 40.0, magnitude_max: 20.0, persistence_per_day: 5.0,
            persistence_max: 15.0, trend: 10.0, multi_feature: 5.0, age: 5.0, old_age_years: 8.0,
        }
    }
}

/// Bitta og'ish: `change / min_rel` — minimal chegaradan necha marta katta; `trending` — sekin yomonlashish.
#[derive(Clone, Copy, Debug)]
pub struct Deviation {
    pub change: f64,
    pub min_rel: f64,
    pub trending: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Level {
    Green,
    Yellow,
    Red,
}

pub fn level_of(risk: f64, c: &RiskConfig) -> Level {
    if risk >= c.red {
        Level::Red
    } else if risk >= c.yellow {
        Level::Yellow
    } else {
        Level::Green
    }
}

/// JS `Math.round` (yarim yuqoriga) bilan bir xil yaxlitlash.
fn js_round(x: f64) -> f64 {
    (x + 0.5).floor()
}

/// Statistik anomaliya bali. `deviations` — faqat `anomalous` bo'lganlar (bo'sh bo'lmasligi kerak).
pub fn anomaly_risk(deviations: &[Deviation], days_active: f64, age_years: Option<f64>, c: &RiskConfig) -> f64 {
    let strongest = deviations.iter().map(|d| d.change / d.min_rel).fold(f64::NEG_INFINITY, f64::max);
    let parts = [
        c.anomaly_base,
        ((strongest - 1.0) * c.magnitude_max).clamp(0.0, c.magnitude_max),
        (days_active * c.persistence_per_day).clamp(0.0, c.persistence_max),
        if deviations.iter().any(|d| d.trending) { c.trend } else { 0.0 },
        if deviations.len() > 1 { c.multi_feature } else { 0.0 },
        if age_years.is_some_and(|a| a >= c.old_age_years) { c.age } else { 0.0 },
    ];
    js_round(parts.iter().sum::<f64>().clamp(0.0, 100.0))
}

/// Anomaliya yo'q qurilma uchun "past xavf" bali (sariqdan doim past).
pub fn quiet_risk(deviations: &[Deviation], c: &RiskConfig) -> f64 {
    let worst = deviations.iter().map(|d| d.change / d.min_rel).fold(0.0, f64::max);
    js_round((worst * (c.yellow - 10.0)).clamp(0.0, c.yellow - 1.0))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn darajalar() {
        let c = RiskConfig::default();
        assert_eq!(level_of(39.0, &c), Level::Green);
        assert_eq!(level_of(40.0, &c), Level::Yellow);
        assert_eq!(level_of(70.0, &c), Level::Red);
    }

    #[test]
    fn bal_qismlari_qoshiladi() {
        let c = RiskConfig::default();
        let d = [Deviation { change: 0.3, min_rel: 0.15, trending: true }, Deviation { change: 0.2, min_rel: 0.2, trending: false }];
        // 40 + 20 (2x chegaradan) + 10 (2 kun) + 10 (trend) + 5 (2 xususiyat) + 5 (10 yosh) = 90
        assert_eq!(anomaly_risk(&d, 2.0, Some(10.0), &c), 90.0);
        assert!(quiet_risk(&d, &c) <= 39.0);
    }
}
