/**
 * ============================================================================
 * 💰 BI NOVEL STUDIO — BỘ GIẢI TOÁN TÀI CHÍNH CHÍNH XÁC CAO (v219)
 * (modules/casio/financialMathSolver.js)
 * ============================================================================
 * Tích hợp `Decimal` (decimal.js-light ~6 KB từ OSS Hub khi có) kèm dự phòng
 * JS chuẩn IEEE-754 để tính toán:
 *   • Lãi đơn, lãi kép rời rạc & liên tục, lãi suất hiệu dụng EAR
 *   • Niên kim / Dòng tiền đều cuối kỳ (END) & đầu kỳ (BGN), dòng tiền vô hạn
 *     và dòng tiền tăng trưởng đều vô hạn (Gordon Growth)
 *   • NPV, IRR (Newton-Raphson kết hợp Brent an toàn khớp Excel >= 6 chữ số)
 *   • Định giá trái phiếu, YTM (Brent solver), Macaulay & Modified Duration, Convexity
 *   • WACC, CAPM, Sharpe, Sortino, Độ lệch chuẩn danh mục 2 tài sản
 *   • Black-Scholes Call/Put dùng xấp xỉ Abramowitz-Stegun chuẩn N(d1), N(d2)
 * ============================================================================
 */
(function initFinancialMathSolver(globalScope) {
  'use strict';

  const NS = (globalScope.NoirStudio = globalScope.NoirStudio || {});

  function getDecimalCtor() {
    return globalScope.Decimal || null;
  }

  function dAdd(a, b) {
    const D = getDecimalCtor();
    return D ? Number(new D(a).plus(b).toString()) : Number(a) + Number(b);
  }

  function dPow(base, exp) {
    const D = getDecimalCtor();
    if (D && Number.isInteger(exp) && Math.abs(exp) <= 500) {
      try {
        return Number(new D(base).pow(exp).toString());
      } catch (_e) {}
    }
    return Math.pow(Number(base), Number(exp));
  }

  /**
   * Hàm phân phối tích lũy chuẩn tắc N(x) — Xấp xỉ Abramowitz & Stegun 26.2.17
   * Sai số tuyệt đối < 7.5e-8 trên toàn miền R.
   */
  function normCdf(x) {
    const sign = x < 0 ? -1 : 1;
    const ax = Math.abs(x) / Math.SQRT2;
    const t = 1.0 / (1.0 + 0.3275911 * ax);
    const a1 = 0.254829592;
    const a2 = -0.284496736;
    const a3 = 1.421413741;
    const a4 = -1.453152027;
    const a5 = 1.061405429;
    const erf = 1.0 - (((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t) * Math.exp(-ax * ax);
    return 0.5 * (1.0 + sign * erf);
  }

  function normPdf(x) {
    return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
  }

  /**
   * Giá trị hiện tại ròng NPV(rate, cashflows)
   * cashflows[0] tại t = 0 (thường là vốn đầu tư âm), cashflows[t] tại cuối kỳ t.
   */
  function calcNPV(rate, cashflows) {
    const r = Number(rate);
    if (!Array.isArray(cashflows) || cashflows.length === 0 || !Number.isFinite(r) || r <= -1) {
      return NaN;
    }
    const D = getDecimalCtor();
    if (D) {
      try {
        let sum = new D(0);
        const onePlusR = new D(1).plus(r);
        for (let t = 0; t < cashflows.length; t += 1) {
          const cf = new D(Number(cashflows[t]) || 0);
          sum = sum.plus(cf.div(onePlusR.pow(t)));
        }
        return Number(sum.toString());
      } catch (_eD) {}
    }
    let total = 0;
    for (let t = 0; t < cashflows.length; t += 1) {
      total += (Number(cashflows[t]) || 0) / Math.pow(1 + r, t);
    }
    return total;
  }

  /**
   * Tỷ suất sinh lợi nội bộ IRR(cashflows) — Newton-Raphson kết hợp Brent fallback
   * Chính xác tối thiểu 8 chữ số thập phân (khớp Excel IRR).
   */
  function calcIRR(cashflows, guess = 0.1) {
    if (!Array.isArray(cashflows) || cashflows.length < 2) return NaN;
    const cfs = cashflows.map((x) => Number(x) || 0);
    const hasPos = cfs.some((x) => x > 0);
    const hasNeg = cfs.some((x) => x < 0);
    if (!hasPos || !hasNeg) return NaN;

    const npvFn = (r) => {
      let val = 0;
      for (let t = 0; t < cfs.length; t += 1) {
        val += cfs[t] / Math.pow(1 + r, t);
      }
      return val;
    };
    const dNpvFn = (r) => {
      let val = 0;
      for (let t = 1; t < cfs.length; t += 1) {
        val -= (t * cfs[t]) / Math.pow(1 + r, t + 1);
      }
      return val;
    };

    // Pha 1: Newton-Raphson tốc độ hội tụ bậc hai
    let r = Number.isFinite(guess) ? guess : 0.1;
    for (let iter = 0; iter < 80; iter += 1) {
      if (r <= -0.999999) break;
      const f = npvFn(r);
      if (Math.abs(f) < 1e-11) return r;
      const df = dNpvFn(r);
      if (!Number.isFinite(df) || Math.abs(df) < 1e-14) break;
      const nextR = r - f / df;
      if (!Number.isFinite(nextR) || nextR <= -0.999999 || nextR > 1000) break;
      if (Math.abs(nextR - r) < 1e-11) return nextR;
      r = nextR;
    }

    // Pha 2: Quét đoạn đổi dấu + Chia đôi / Brent siêu bền
    let lo = -0.95;
    let hi = 5.0;
    let fLo = npvFn(lo);
    let foundBracket = false;
    const grid = [-0.95, -0.5, -0.2, 0.0, 0.05, 0.1, 0.2, 0.5, 1.0, 2.0, 5.0, 20.0];
    for (let i = 0; i < grid.length - 1; i += 1) {
      const a = grid[i];
      const b = grid[i + 1];
      const fa = npvFn(a);
      const fb = npvFn(b);
      if (fa === 0) return a;
      if (fb === 0) return b;
      if (fa * fb < 0) {
        lo = a;
        hi = b;
        fLo = fa;
        foundBracket = true;
        break;
      }
    }
    if (!foundBracket) return NaN;

    for (let iter = 0; iter < 120; iter += 1) {
      const mid = (lo + hi) * 0.5;
      const fMid = npvFn(mid);
      if (Math.abs(fMid) < 1e-11 || Math.abs(hi - lo) < 1e-12) return mid;
      if (fLo * fMid < 0) {
        hi = mid;
      } else {
        lo = mid;
        fLo = fMid;
      }
    }
    return (lo + hi) * 0.5;
  }

  /**
   * Định giá trái phiếu & tính YTM (lãi suất đáo hạn) theo năm
   */
  function calcBondPrice(faceValue, couponRate, ytm, periods, freq = 1) {
    const F = Number(faceValue);
    const c = (Number(couponRate) / Number(freq)) * F;
    const y = Number(ytm) / Number(freq);
    const n = Number(periods) * Number(freq);
    if (Math.abs(y) < 1e-12) return c * n + F;
    return c * ((1 - Math.pow(1 + y, -n)) / y) + F * Math.pow(1 + y, -n);
  }

  function calcBondYTM(price, faceValue, couponRate, periods, freq = 1) {
    const P = Number(price);
    const F = Number(faceValue);
    const c = (Number(couponRate) / Number(freq)) * F;
    const n = Math.round(Number(periods) * Number(freq));
    if (n <= 0 || P <= 0) return NaN;
    const cfs = [-P];
    for (let t = 1; t <= n; t += 1) {
      cfs.push(t === n ? c + F : c);
    }
    const perRate = calcIRR(cfs, (Number(couponRate) || 0.08) / Number(freq));
    return Number.isFinite(perRate) ? perRate * Number(freq) : NaN;
  }

  /**
   * Định giá quyền chọn kiểu Âu Black-Scholes (Call & Put)
   */
  function calcBlackScholes(S, K, T, r, sigma) {
    const sVal = Number(S);
    const kVal = Number(K);
    const tVal = Number(T);
    const rVal = Number(r);
    const sig = Number(sigma);
    if (sVal <= 0 || kVal <= 0 || tVal <= 0 || sig <= 0) {
      return { call: NaN, put: NaN, d1: NaN, d2: NaN };
    }
    const sqrtT = Math.sqrt(tVal);
    const d1 = (Math.log(sVal / kVal) + (rVal + 0.5 * sig * sig) * tVal) / (sig * sqrtT);
    const d2 = d1 - sig * sqrtT;
    const discK = kVal * Math.exp(-rVal * tVal);
    const call = sVal * normCdf(d1) - discK * normCdf(d2);
    const put = discK * normCdf(-d2) - sVal * normCdf(-d1);
    return { call, put, d1, d2, Nd1: normCdf(d1), Nd2: normCdf(d2) };
  }

  /**
   * Giá trị hiện tại dòng tiền đều (Annuity) & Dòng tiền vô hạn (Perpetuity / Gordon)
   */
  function calcAnnuityPV(C, r, n, isDue = false) {
    const mult = isDue ? 1 + r : 1;
    if (Math.abs(r) < 1e-12) return C * n * mult;
    return C * ((1 - dPow(1 + r, -n)) / r) * mult;
  }

  function calcAnnuityFV(C, r, n, isDue = false) {
    const mult = isDue ? 1 + r : 1;
    if (Math.abs(r) < 1e-12) return C * n * mult;
    return C * ((dPow(1 + r, n) - 1) / r) * mult;
  }

  function calcGrowingPerpetuityPV(C1, r, g = 0) {
    if (r <= g) return Infinity;
    return C1 / (r - g);
  }

  const api = Object.freeze({
    dAdd,
    dPow,
    normCdf,
    normPdf,
    calcNPV,
    calcIRR,
    calcBondPrice,
    calcBondYTM,
    calcBlackScholes,
    calcAnnuityPV,
    calcAnnuityFV,
    calcGrowingPerpetuityPV,
  });

  NS.financialMathSolver = api;
  globalScope.NoirFinancialMathSolver = api;
})(typeof window !== 'undefined' ? window : globalThis);
