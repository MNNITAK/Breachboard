#!/bin/bash

# Start PHP-FPM
php-fpm7 -D

# Start Nginx
nginx -g "daemon off;"