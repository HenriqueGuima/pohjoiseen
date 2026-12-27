# www/vendor.js

number-flow (MIT), the web version of a package gm-tracker uses. To rebuild, in an empty folder:

    npm i number-flow@0.6.2 esbuild
    printf "import 'number-flow';\n" > in.js
    npx esbuild in.js --bundle --minify --format=iife --target=chrome80 --legal-comments=none --outfile=vendor.js

Then put the licence back at the top. The app works without the file, just without the rolling numbers.

canvas-confetti was here until 0.12.0. Its full-screen canvas in a worker left Henrique's phone with a white screen
(2026-12-27), so `burst` and `snow` in `index.html` animate ordinary elements instead. Don't bring a canvas back.
