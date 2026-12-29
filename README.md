# ವೇತನ ದಾಖಲೆ · Salary Record (v2.4)

A salary, leave, attendance and income-tax record for a Karnataka government employee, in Kannada and English.
This copy carries no one's personal details. Every phone starts with an empty record; all entries stay in that phone's own storage and are never sent anywhere.

- Install on Android: open the GitHub Pages link in Chrome → ⋮ → Install app (or Add to Home screen).
- Works offline once opened (fonts and libraries are in the app; `sw.js` keeps the files).
- Backup: More → Backup → Save backup file (optional password). Restore shows a comparison first and keeps an Undo. A new phone starts empty: restore the backup file there to bring the entries back.
- v2.3: Back button goes to the earlier screen, number boxes refuse text and minus signs, PIN waits after 5 wrong tries and has a "Forgot my PIN" way (date of birth and date of joining), a red backup reminder after 14 days, made-up sample entries are marked and can be cleared, Home shows the latest net pay, estimated tax and this month's entry, PDF and Excel files are saved through the phone's Share list or Downloads.
- v2.4: Backup → "Bring in data from the old Excel": picks a salary Excel (.xls / .xlsx) on the phone, shows what will come in with a check against the Excel's own totals, then adds it (with Undo). Only the salary, KGID and DA Arrears sheets are used; the file is read on the phone and goes nowhere. Rows of the Excel after the last real pay slip (plans for later months) are left out. A "history file" (.json) from the owner's own copy can add months the Excel lacks, KGID bond details and settings. Settings → Attendance: "attendance begins on" and "leave records begin on" days (before them nothing is marked or counted), latitude / longitude boxes and a one-tap preset for the Tumkur District Court Complex. The history file can also carry the EL and HPL opening balances (filled only where the phone has none).
- v2.5.2: updates arrive by themselves. The phone looks for a new version whenever the app is opened or comes to the front (and every 30 minutes while open), keeps the new files, and the app is new the next time it is opened; an app that has been open all along shows a small bar with one tap to update. The entries are never touched. The office circle for attendance is 13.34635, 77.10267, 300 m (copies still holding the older preset move to it once).
- Updates of the app never change the entries on the phone. Clearing Chrome's site data for this site removes them, so keep a backup file.

Libraries kept in `lib/`: SheetJS xlsx 0.18.5 (Apache-2.0), qrcode-generator 2.0.4 (MIT), html2canvas 1.4.1 (MIT), jsPDF 2.5.1 (MIT), face-api (MIT). Fonts in `fonts/`: Noto Sans and Noto Sans Kannada (SIL OFL 1.1, see fonts/OFL.txt).
