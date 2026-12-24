cd C:\Users\sk629\Desktop\WryxHub
timeout 120 pnpm test > "%TEMP%\test_out.txt" 2> "%TEMP%\test_err.txt"
echo Done with code %ERROR%