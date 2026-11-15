# Spreadsheet Formulas

Generated from `site/reference/spreadsheet-functions.md` for the docs route `/reference/spreadsheet-functions`.

# Spreadsheet Formulas

A cell input that starts with `=` is a formula. IronCalc evaluates it. Métis adds the vault reference forms below and the autocomplete catalog; everything else is IronCalc behavior, so check the IronCalc docs when a result surprises you.

The `[[note]].field` targets here also work in `{{...}}` expressions from HTML blocks. See [Vault Expressions](/reference/vault-expressions).

## Syntax in one paragraph

Formulas use the usual spreadsheet grammar: `+ - * / ^` for arithmetic, `&` to join text (`="26q" & 1`), comparisons such as `E4>0.9` inside `IF`, parentheses for precedence, and `C2:C7` for a range in the same sheet. A `$` pins what follows it when the formula is copied: `$C$4` stays fixed, `C$4` keeps its row, `$C4` keeps its column.

## Formulas from the caseload plan

`sumi-caseload-plan.md` has one row per matter: column A names it, B holds hours, C fees billed, D the quarterly target and E the share of target reached. Lívia uses these at the monthly billing close:

| Formula | What it gives her |
| --- | --- |
| `=SUM(C2:C4)` | Fees billed across the three matters. |
| `=C2/SUM($C$2:$C$4)` | One matter's share of the total; copy it down and the range stays put. |
| `=SUM(C2:C4)-SUM(B2:B4)*450` | Fees above a R$ 450 hourly floor. |
| `=IF(D2=0, 0, C2/D2)` | Share of target, without a divide-by-zero on a matter that has none yet. Format the cell `0.00%`. |
| `=IFERROR(C2/B2, 0)` | Effective hourly rate, 0 when no hours are logged. |
| `=IFS(E2>=1, "On target", E2>=0.8, "Close", TRUE, "Behind")` | A label for the partners meeting. |
| `=EOMONTH(TODAY(), 0)` | The close date for this month. |
| `=YEAR(F2) & "q" & ROUNDUP(MONTH(F2)/3, 0)` | The quarter label, `2026q1` style, from a date in F. |
| `=XLOOKUP("Padaria Aurora", A2:A20, C2:C20)` | Aurora's fees, by name. `MATCH`, `INDEX` and `VLOOKUP` work too. |
| `=B2*[[sumi-fee-schedule]].$B$2` | Hours times the rate kept in another sheet note. |
| `=IF([[project-lins-estate]].status="Closed", 0, C4)` | Zero out a matter whose note says it is closed. |

## Vault references

The last two rows above reach outside the grid. A wikilink, a dot, and then one of three things.

**A property name** reads one scalar from that note's frontmatter, and further dots walk nested keys:

```txt
=[[project-lins-estate]].status
=[[person-caio-mendes]].workload.hours_per_week
=[[clients/padaria-aurora.md]].retainer
```

Strings, numbers and booleans come through as literals. A list or map, a missing key, a missing note or a link that matches more than one note gives `#N/A`. A single segment that looks like an A1 address, `B2` for instance, is always read as a cell, so avoid property names in that shape.

**A number** reads one line of the note body, counted from 1 after the frontmatter, commas and all:

```txt
=[[partners-meeting-2026-03-02]].3
```

**An A1 address** reads one cell from another sheet note, and `$` pins column or row exactly as it does inside a sheet:

```txt
=[[sumi-fee-schedule]].C4
=ROUND([[sumi-fee-schedule]].$D$9/12, 2)
```

Cross-note references are single cells. Ranges only work inside one sheet note. The address form splits the target's grid on commas; the line form returns the line untouched.

References that point at other references resolve four levels deep. A deeper chain or a cycle shows `#N/A`.

## Autocomplete

Type two characters of a function name inside a formula and the suggestion list opens. It matches on prefix, in catalog order, and shows at most eight entries. Names with digits and dots work, so `BIN2DEC` and `ERFC.PRECISE` are reachable. Accepting a suggestion inserts the name and an opening parenthesis unless one is already there.

A token ends at `=`, `+`, `-`, `*`, `/`, `^`, `&`, `(`, `,`, `;` or `{`, which is how `=SUM(AVE` still suggests `AVERAGE`.

## The catalog

195 IronCalc functions are in the catalog. Group names below are the labels the suggestion list shows, and the count is how many that group contributes.

| Group | Functions |
| --- | --- |
| Math and trigonometry (28) | `ABS` `ACOS` `ACOSH` `ASIN` `ASINH` `ATAN` `ATAN2` `ATANH` `COS` `COSH` `PI` `POWER` `PRODUCT` `RAND` `RANDBETWEEN` `ROUND` `ROUNDDOWN` `ROUNDUP` `SIN` `SINH` `SQRT` `SQRTPI` `SUBTOTAL` `SUM` `SUMIF` `SUMIFS` `TAN` `TANH` |
| Statistical (14) | `AVERAGE` `AVERAGEA` `AVERAGEIF` `AVERAGEIFS` `COUNT` `COUNTA` `COUNTBLANK` `COUNTIF` `COUNTIFS` `GEOMEAN` `MAX` `MAXIFS` `MIN` `MINIFS` |
| Logical (11) | `AND` `FALSE` `IF` `IFERROR` `IFNA` `IFS` `NOT` `OR` `SWITCH` `TRUE` `XOR` |
| Text (22) | `CONCAT` `CONCATENATE` `EXACT` `FIND` `LEFT` `LEN` `LOWER` `MID` `REPT` `RIGHT` `SEARCH` `SUBSTITUTE` `T` `TEXT` `TEXTAFTER` `TEXTBEFORE` `TEXTJOIN` `TRIM` `UNICODE` `UPPER` `VALUE` `VALUETOTEXT` |
| Date and time (8) | `DATE` `DAY` `EDATE` `EOMONTH` `MONTH` `NOW` `TODAY` `YEAR` |
| Lookup and reference (13) | `CHOOSE` `COLUMN` `COLUMNS` `HLOOKUP` `INDEX` `INDIRECT` `LOOKUP` `MATCH` `OFFSET` `ROW` `ROWS` `VLOOKUP` `XLOOKUP` |
| Information (17) | `ERROR.TYPE` `FORMULATEXT` `ISBLANK` `ISERR` `ISERROR` `ISEVEN` `ISFORMULA` `ISLOGICAL` `ISNA` `ISNONTEXT` `ISNUMBER` `ISODD` `ISREF` `ISTEXT` `NA` `SHEET` `TYPE` |
| Financial (28) | `CUMIPMT` `CUMPRINC` `DB` `DDB` `DOLLARDE` `DOLLARFR` `EFFECT` `FV` `IPMT` `IRR` `ISPMT` `MIRR` `NOMINAL` `NPER` `NPV` `PDURATION` `PMT` `PPMT` `PV` `RATE` `RRI` `SLN` `SYD` `TBILLEQ` `TBILLPRICE` `TBILLYIELD` `XIRR` `XNPV` |
| Engineering (54) | `BESSELI` `BESSELJ` `BESSELK` `BESSELY` `BIN2DEC` `BIN2HEX` `BIN2OCT` `BITAND` `BITLSHIFT` `BITOR` `BITRSHIFT` `BITXOR` `COMPLEX` `CONVERT` `DEC2BIN` `DEC2HEX` `DEC2OCT` `DELTA` `ERF` `ERF.PRECISE` `ERFC` `ERFC.PRECISE` `GESTEP` `HEX2BIN` `HEX2DEC` `HEX2OCT` `IMABS` `IMAGINARY` `IMARGUMENT` `IMCONJUGATE` `IMCOS` `IMCOSH` `IMCOT` `IMCSC` `IMCSCH` `IMDIV` `IMEXP` `IMLN` `IMLOG10` `IMLOG2` `IMPOWER` `IMPRODUCT` `IMREAL` `IMSEC` `IMSECH` `IMSIN` `IMSINH` `IMSQRT` `IMSUB` `IMSUM` `IMTAN` `OCT2BIN` `OCT2DEC` `OCT2HEX` |

A name missing from that table is missing from autocomplete, which does not prove IronCalc rejects it. Type it out in full and look at the cell.

Forty of the names carry a hand-written signature and one-line description in the suggestion list: the arithmetic and aggregation workhorses, the `IF` family, the lookups, the date parts and the common text functions. The rest fall back to a generic label naming their group.

## IronCalc documentation

Upstream pages carry the per-function syntax. They also cover functions the bundled IronCalc build may not have yet.

| Group | Page |
| --- | --- |
| Math and trigonometry | [math-and-trigonometry](https://docs.ironcalc.com/functions/math-and-trigonometry.html) |
| Statistical | [statistical](https://docs.ironcalc.com/functions/statistical.html) |
| Logical | [logical](https://docs.ironcalc.com/functions/logical.html) |
| Text | [text](https://docs.ironcalc.com/functions/text.html) |
| Date and time | [date-and-time](https://docs.ironcalc.com/functions/date-and-time.html) |
| Lookup and reference | [lookup-and-reference](https://docs.ironcalc.com/functions/lookup-and-reference.html) |
| Information | [information](https://docs.ironcalc.com/functions/information.html) |
| Financial | [financial](https://docs.ironcalc.com/functions/financial.html) |
| Engineering | [engineering](https://docs.ironcalc.com/functions/engineering.html) |

Also useful: [value types](https://docs.ironcalc.com/features/value-types.html), [error types](https://docs.ironcalc.com/features/error-types.html), [optional arguments](https://docs.ironcalc.com/features/optional-arguments.html), [formatting values](https://docs.ironcalc.com/features/formatting-values.html) and [unsupported features](https://docs.ironcalc.com/features/unsupported-features.html).