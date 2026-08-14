# Интеграция с 1С

Базовый адрес production API: `https://hlebmtsensk.ru/api/1c`.

Во всех запросах передавайте заголовок:

```http
Authorization: Bearer <ONE_C_API_TOKEN>
```

Токен создаётся на сервере командой `openssl rand -hex 32`, записывается в
`/opt/bakery/.env` как `ONE_C_API_TOKEN=...`, после чего контейнер приложения
перезапускается.

## Заказы

### Получение

```bash
curl -H "Authorization: Bearer $ONE_C_API_TOKEN" \
  "https://hlebmtsensk.ru/api/1c/orders?status=new&limit=100"
```

Параметры: `status` (`new`, `confirmed`, `in_production`, `delivered`,
`cancelled` или `all`), `dateFrom`, `dateTo`, `limit` (до 500), `cursor`.
По умолчанию возвращаются только новые заказы. Для следующей страницы передайте
полученный `nextCursor`.

Ответ содержит `siteOrderId`, `oneCOrderId`, статус, даты, контрагента, точку,
адрес и массив `items`. Все суммы и количества передаются числами.

Полный заказ: `GET /orders/{siteOrderId}`.

Excel: `GET /orders/export.xlsx?status=new`.

XML: `GET /orders/{siteOrderId}.xml`.

### Номер 1С и статусы

```bash
curl -X PATCH \
  -H "Authorization: Bearer $ONE_C_API_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"oneCOrderId":"ЗК-0000123","status":"confirmed"}' \
  "https://hlebmtsensk.ru/api/1c/orders/SITE_ORDER_ID"
```

Допустимые переходы: `new -> confirmed -> in_production -> delivered`.
В `cancelled` можно перейти из `new`, `confirmed` и `in_production`.
Повтор запроса с тем же номером и статусом безопасен.

## Импорт JSON

Каждый метод принимает либо JSON-массив, либо объект `{ "items": [...] }`.
Параметр `dryRun=true` проверяет данные и откатывает изменения. Параметр
`replace=true` включает полную замену соответствующего справочника; без него
отсутствующие записи не изменяются.

### Ценовые категории

`POST /price-categories`

```json
{"items":[{"externalId":"PRICE-RETAIL","name":"Розница","isActive":true}]}
```

### Контрагенты и точки

`POST /counterparties`

```json
{
  "items": [{
    "externalId": "CLIENT-001",
    "name": "ООО Пример",
    "inn": "1234567890",
    "status": "active",
    "priceCategoryExternalId": "PRICE-RETAIL",
    "points": [{
      "externalId": "POINT-001",
      "name": "Магазин №1",
      "address": "г. Мценск, ул. Ленина, 1"
    }]
  }]
}
```

### Номенклатура

`POST /products`

```json
{
  "items": [{
    "externalId": "000000014",
    "name": "Хлеб ржаной",
    "category": "Хлеб",
    "unit": "шт",
    "barcode": "4600000000000",
    "packageType": "Лоток",
    "isActive": true,
    "sortOrder": 10
  }]
}
```

### Цены

`POST /prices`

```json
{
  "items": [{
    "priceCategoryExternalId": "PRICE-RETAIL",
    "productExternalId": "000000014",
    "price": 45.50
  }]
}
```

Цена `0` удаляет цену для пары «категория + товар». Рекомендуемый порядок
загрузки: ценовые категории, контрагенты, товары, цены.

## XLS/XLSX

Те же четыре POST-метода принимают `multipart/form-data` с полем `file`.
Поддерживаются `.xls` и `.xlsx`, размер до 10 МБ. Заголовки колонок совпадают с
полями JSON.

Пустые XLSX-шаблоны:

- `GET /templates/counterparties.xlsx`
- `GET /templates/products.xlsx`
- `GET /templates/price-categories.xlsx`
- `GET /templates/prices.xlsx`

```bash
curl -X POST \
  -H "Authorization: Bearer $ONE_C_API_TOKEN" \
  -F "file=@products.xlsx" \
  "https://hlebmtsensk.ru/api/1c/products?dryRun=true"
```

Успешный импорт возвращает счётчики созданных и обновлённых записей. Ошибка
проверки возвращает HTTP 422 и массив `errors`; импорт полностью откатывается.

## Развёртывание

После обновления проекта на сервере:

```bash
cd /opt/bakery
printf '\nONE_C_API_TOKEN=%s\n' "$(openssl rand -hex 32)" | sudo tee -a .env
sudo docker compose up -d --build --force-recreate app nginx
sudo docker compose logs --tail=100 app
```

Не отправляйте токен в переписке и не храните его в исходном коде.
