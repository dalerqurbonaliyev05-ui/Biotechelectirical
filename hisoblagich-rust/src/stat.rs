//! Robust statistika: median, MAD, Theil–Sen. JS dagi `engine/util.js` bilan bir xil natija beradi.

/// Median. Bo'sh massiv uchun `None`.
pub fn median(values: &[f64]) -> Option<f64> {
    if values.is_empty() {
        return None;
    }
    let mut s = values.to_vec();
    s.sort_by(|a, b| a.total_cmp(b));
    let m = s.len() / 2;
    Some(if s.len() % 2 == 1 { s[m] } else { (s[m - 1] + s[m]) / 2.0 })
}

/// Median absolute deviation (markaz — median).
pub fn mad(values: &[f64]) -> Option<f64> {
    let center = median(values)?;
    let dev: Vec<f64> = values.iter().map(|v| (v - center).abs()).collect();
    median(&dev)
}

/// Theil–Sen qiyaligi: barcha juftliklar qiyaligining medianasi (chetga chiqishlarga chidamli).
pub fn theil_sen(points: &[(f64, f64)]) -> f64 {
    let mut slopes = Vec::with_capacity(points.len() * points.len() / 2);
    for i in 0..points.len() {
        for j in i + 1..points.len() {
            let dx = points[j].0 - points[i].0;
            if dx != 0.0 {
                slopes.push((points[j].1 - points[i].1) / dx);
            }
        }
    }
    median(&slopes).unwrap_or(0.0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn median_toq_va_juft() {
        assert_eq!(median(&[3.0, 1.0, 2.0]), Some(2.0));
        assert_eq!(median(&[4.0, 1.0, 2.0, 3.0]), Some(2.5));
        assert_eq!(median(&[]), None);
    }

    #[test]
    fn mad_chetga_chiqishga_chidamli() {
        // 1000 — chetga chiqish, MAD unga deyarli sezgir emas
        assert_eq!(mad(&[10.0, 11.0, 9.0, 10.0, 1000.0]), Some(1.0));
    }

    #[test]
    fn theil_sen_togri_chiziq() {
        let pts: Vec<(f64, f64)> = (0..10).map(|x| (x as f64, 2.0 * x as f64 + 1.0)).collect();
        assert!((theil_sen(&pts) - 2.0).abs() < 1e-12);
    }
}
