# Безопасность production

## Что исправлено в приложении

| Проверка | Результат |
|---|---|
| Перебор пароля менеджера | 5 попыток за 15 минут на IP и временная блокировка учётной записи после 5 ошибок |
| Доступ менеджера к клиентским API | Клиентские маршруты принимают только клиентский JWT |
| JWT | Только схема `Bearer` и алгоритм `HS256` |
| Загрузка файлов | Раздельные фильтры XLSX/XML, лимит 10 МБ, запрет DOCTYPE и XML entities |
| Excel-библиотека | Уязвимая зависимость заменена на поддерживаемую |
| Заголовки браузера | Добавлен строгий CSP с разрешениями, необходимыми для MAX |
| API | Проведён аудит маршрутов, ответы API запрещено кешировать |
| Зависимости | `npm audit` для backend, dashboard и miniapp: 0 уязвимостей |

Ответ `404 {"error":"Not found"}` на `/api/` не раскрывает данные и сам по себе не является
уязвимостью. MODX в проекте не используется: фактический стек — Node.js, React и PostgreSQL.

## Почта домена

DNS-записи зависят от того, отправляет ли домен почту.

Если почта `@hlebmtsensk.ru` не используется:

- TXT для `@`: `v=spf1 -all`
- TXT для `_dmarc`: `v=DMARC1; p=reject`
- DKIM не требуется, потому что легитимных отправителей нет.

Если почта используется, сначала выберите почтового провайдера. SPF и DKIM нужно
взять из его панели. В SPF должна быть только одна запись. Для DMARC сначала
можно включить мониторинг:

`v=DMARC1; p=none; rua=mailto:<существующий адрес для отчётов>`

После проверки SPF и DKIM переведите политику на `quarantine`, затем на `reject`.
Не указывайте адрес для отчётов, если ящик не существует.

## Дополнительная защита панели

Панель уже защищена паролем, ролями, лимитом 5 попыток за 15 минут и временной
блокировкой учётной записи. Дополнительный Basic Auth включайте только если всем
менеджерам можно передать второй общий пароль. Он закроет страницу панели, но не
заменяет JWT-защиту API.

На внешнем nginx:

```bash
sudo apt-get update
sudo apt-get install -y apache2-utils
sudo htpasswd -c /etc/nginx/.htpasswd-bakery bakery-admin
```

В HTTPS-блок `server` добавьте отдельный location перед общим `location /`:

```nginx
location ^~ /manager/ {
    auth_basic "Bakery manager panel";
    auth_basic_user_file /etc/nginx/.htpasswd-bakery;

    proxy_pass http://127.0.0.1:8080;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

Затем:

```bash
sudo nginx -t
sudo systemctl reload nginx
```

Не используйте IP whitelist для сотрудников с мобильным или динамическим IP:
они потеряют доступ после смены адреса.
