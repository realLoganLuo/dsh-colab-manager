# Acceptance Report Template — DSH Colab Manager (`v0.1.0`)

Copy this structure to `docs/acceptance/ACCEPTANCE_REPORT.md` when completing Codex Computer Use verification, and write the companion machine-readable JSON to `docs/acceptance/acceptance-result.json`.

---

## Summary Metadata
- **Acceptance Timestamp:** `<YYYY-MM-DD HH:MM:SS TZ>`
- **OS Version:** `<macOS version + Apple Silicon chip>`
- **DeepSeek Harness Version:** `0.4.0-rc.1`
- **Plugin Version:** `dsh-colab-manager@0.1.0`
- **Acceptance Environment:** `<Real Desktop / Isolated Profile / Mock Fault Injection>`
- **Pre-Test Compute Units Balance:** `<X.XX CU>`
- **Post-Test Compute Units Balance:** `<X.XX CU>`
- **Compute Units Consumed During Test:** `<0.00 CU or delta>`
- **Residual Cloud Resources:** `None (verified via colab sessions)`
- **Final Conclusion:** `<PASS | PASS_WITH_LIMITATIONS | FAIL | BLOCKED>`

---

## Test Matrix

| ID | 测试项 | 预期结果 | 实际结果 | 状态 | 测试方式 | 截图 |
|----|--------|----------|----------|------|----------|------|
| A-01 | DSH 正常启动与插件加载 | 无报错，插件已启用 | | PASS / FAIL / BLOCKED / NOT_TESTED / NOT_APPLICABLE | REAL_DESKTOP / REAL_ACCOUNT / MOCK / AUTOMATED / MANUAL_REVIEW | `01-plugin-entry.png` |

---

## Issues Found

### Bug Template (Repeat per issue)
- **Bug ID:** `BUG-001`
- **Severity:** `P0 | P1 | P2 | P3`
- **Summary:** `<concise title>`
- **Steps to Reproduce:**
  1. ...
- **Expected Result:** ...
- **Actual Result:** ...
- **Screenshot Evidence:** `docs/acceptance/screenshots/<file>.png`
- **Impact Scope:** ...
- **Suggested Fix Direction:** ...

---

## Companion JSON Schema (`docs/acceptance/acceptance-result.json`)

```json
{
  "plugin": "dsh-colab-manager",
  "version": "0.1.0",
  "dshVersion": "0.4.0-rc.1",
  "testedAt": "2026-12-29T18:00:00+08:00",
  "conclusion": "PASS_WITH_LIMITATIONS",
  "cuConsumed": 0,
  "residualResources": false,
  "summary": {
    "pass": 0,
    "fail": 0,
    "blocked": 0,
    "notTested": 0,
    "notApplicable": 0
  },
  "results": [
    {
      "id": "A-01",
      "title": "DSH launches cleanly with plugin loaded",
      "status": "PASS",
      "method": "REAL_DESKTOP",
      "screenshot": "docs/acceptance/screenshots/01-plugin-entry.png",
      "notes": ""
    }
  ],
  "bugs": []
}
```
