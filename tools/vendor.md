# www/vendor.js

The web versions of two packages gm-tracker uses: canvas-confetti (ISC) and number-flow (MIT). To rebuild, in an empty folder:

    npm i canvas-confetti@1.9.4 number-flow@0.6.2 esbuild
    printf "import confetti from 'canvas-confetti';\nimport 'number-flow';\nwindow.confetti = confetti;\n" > in.js
    npx esbuild in.js --bundle --minify --format=iife --target=chrome80 --legal-comments=none --outfile=vendor.js

Then put the licences back at the top. The app works without the file, just without the animations.
