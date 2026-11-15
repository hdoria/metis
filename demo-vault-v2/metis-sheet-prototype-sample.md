---
type: Note
_display: sheet
tags:
  - spreadsheet
_sheet:
  frozen_rows: 1
  columns:
    A:
      width: 180
    B:
      width: 140
    C:
      width: 140
    D:
      width: 140
    E:
      width: 140
  cells:
    A2:
      bold: true
    A5:
      bold: true
---
Line,April,May,June,Quarter
Retainers,42000,43500,45500,=SUM(B2:D2)
Hourly fees,61000,58500,66000,=SUM(B3:D3)
Office costs,88000,89500,91000,=SUM(B4:D4)
Result,=B2+B3-B4,=C2+C3-C4,=D2+D3-D4,=SUM(B5:D5)
Change,,=(C5-B5)/B5,=(D5-C5)/C5,=(E5-B5)/B5
