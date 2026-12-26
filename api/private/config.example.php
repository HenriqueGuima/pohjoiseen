<?php
// Copy to config.php in ~/pohjoiseen-private/ (OUTSIDE public_html), permissions 600.
// The app never sees these values; only the PHP API on the server reads them.
return [
    'db_dsn'  => 'mysql:host=localhost;dbname=henriqu2_pohjoiseen;charset=utf8mb4',
    'db_user' => 'henriqu2_pohjoiseen',
    'db_pass' => 'CHANGE_ME',
    // 64 random hex chars; same value as the ADMIN_TOKEN GitHub secret. Shorter than 32 = admin endpoints disabled.
    'admin_token' => '',
];
