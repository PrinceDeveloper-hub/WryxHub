cd C:\Users\sk629\Desktop\WryxHub
pnpm tsc -b 2>"%TEMP%\tsc_err.txt" 1>"%TEMP%\tsc_out.txt"
findstr /i "error" "%TEMP%\tsc_err.txt" | head -20
echo TypeScript check complete