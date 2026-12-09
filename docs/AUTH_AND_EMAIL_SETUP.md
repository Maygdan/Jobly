# Настройка входа и сервисных писем Jobly

В Jobly подготовлены вход по Яндекс ID, VK ID и Telegram Login, а также сервисные email для подтверждения адреса и восстановления пароля. Пароли провайдеров и SMTP остаются только в `backend/.env`; браузер получает только список включённых провайдеров.

## 1. Адреса возврата для локального запуска

Укажите эти точные URL в кабинетах приложений (без завершающего `/`):

| Провайдер | Redirect URI |
| --- | --- |
| Яндекс ID | `http://localhost:3000/api/v1/auth/oauth/yandex/callback` |
| VK ID | `http://localhost:3000/api/v1/auth/oauth/vk/callback` |
| Telegram Login | `http://localhost:3000/api/v1/auth/oauth/telegram/callback` |

Локальный HTTP годится только для разработки. Для публикации нужен домен с HTTPS; зарегистрируйте production callback отдельно, внесите его в кабинет провайдера и замените redirect URI в `backend/.env`.

## 2. Яндекс ID

1. Создайте приложение для входа пользователей в кабинете [Яндекс OAuth](https://oauth.yandex.ru/).
2. Включите доступ к API Яндекс ID для получения базовой информации и email (`login:info`, `login:email`). Запрашиваются только данные, нужные Jobly для аккаунта.
3. Добавьте Redirect URI из таблицы выше.
4. Скопируйте Client ID и Client Secret в `backend/.env`:

   ```dotenv
   YANDEX_CLIENT_ID=значение_из_кабинета
   YANDEX_CLIENT_SECRET=значение_из_кабинета
   YANDEX_REDIRECT_URI=http://localhost:3000/api/v1/auth/oauth/yandex/callback
   ```

5. Сервер обменивает одноразовый код на токен, получает профиль через API Яндекс ID, затем сразу удаляет токен из памяти обработки. OAuth-токен Яндекса не сохраняется в аккаунте Jobly.

Официальные инструкции: [создание приложения](https://yandex.com/dev/id/doc/en/register-client), [получение данных пользователя](https://yandex.com/dev/id/doc/en/user-information).

## 3. VK ID

1. Создайте веб-приложение в [кабинете VK ID](https://id.vk.ru/about/business/go).
2. Укажите адрес сайта `http://localhost:3000` и Redirect URI из таблицы выше.
3. Внесите Client ID и callback в `backend/.env`:

   ```dotenv
   VK_CLIENT_ID=значение_из_кабинета
   VK_REDIRECT_URI=http://localhost:3000/api/v1/auth/oauth/vk/callback
   ```

4. Вход использует Authorization Code с PKCE (S256). Проверка профиля выполняется серверным запросом VK ID. Если кабинет VK показывает дополнительный обязательный параметр приложения, заполните его согласно своему типу регистрации.

Официальный [VK ID Web SDK и материалы по интеграции](https://github.com/VKCOM/vkid-web-sdk).

## 4. Telegram Login

1. Создайте или выберите бота через [@BotFather](https://t.me/BotFather).
2. В настройках Login Widget/OIDC зарегистрируйте разрешённый origin `http://localhost:3000` и Redirect URI из таблицы выше.
3. Оставьте для подписи ID token алгоритм **RS256**: сервер проверяет подпись по JWKS Telegram.
4. Внесите Client ID, Client Secret и Redirect URI:

   ```dotenv
   TELEGRAM_CLIENT_ID=значение_из_BotFather
   TELEGRAM_CLIENT_SECRET=значение_из_BotFather
   TELEGRAM_REDIRECT_URI=http://localhost:3000/api/v1/auth/oauth/telegram/callback
   ```

5. Запрашивается только `openid profile`. Телефон и доступ бота к личным сообщениям не запрашиваются.

Официальная [документация Telegram Login/OIDC](https://core.telegram.org/bots/telegram-login).

## 5. Сервисные письма

Используйте SMTP-учётные данные или пароль приложения почтового сервиса, а не пароль от личного почтового ящика. Заполните в `backend/.env`:

```dotenv
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_USER=jobly@example.com
SMTP_PASSWORD=пароль_или_SMTP_ключ
SMTP_FROM=jobly@example.com
APP_BASE_URL=http://localhost:3000
AUTH_REQUIRE_EMAIL_VERIFICATION=true
```

- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` — параметры провайдера почты.
- `SMTP_FROM` — подтверждённый адрес отправителя.
- `APP_BASE_URL` — публичный адрес сайта; для production укажите `https://ваш-домен`.
- `AUTH_REQUIRE_EMAIL_VERIFICATION=true` включает отправку письма подтверждения при регистрации и блокирует вход до перехода по ссылке. Без включённого SMTP локальная регистрация остаётся доступна без подтверждения.

Ссылки имеют ограниченный срок действия: подтверждение — 24 часа, сброс пароля — 30 минут. Запрос восстановления всегда отвечает одинаково, чтобы нельзя было узнать, существует ли email. После смены пароля старые сессии аккаунта отзываются. При отсутствии SMTP запрос восстановления не раскрывает состояние аккаунта; ошибка конфигурации записывается в лог API.

Для production настройте DNS-записи отправителя (обычно SPF и DKIM) по инструкциям вашего SMTP-провайдера и проверьте доставку в почтовые ящики. Не включайте подтверждение регистрации, пока SMTP не настроен.

## 6. Применить настройки

1. Скопируйте новые переменные из `backend/.env.example` в существующий `backend/.env`, не заменяя текущие HH и прочие секреты.
2. Перезапустите API:

   ```powershell
   docker compose up -d --build api frontend
   docker compose logs --tail 50 api
   ```

3. Откройте `/login` или `/register`. Кнопки провайдеров появятся только для полностью настроенных интеграций.
4. Проверьте каждый callback отдельно: откройте вход, выберите провайдера, подтвердите разрешения и убедитесь, что браузер вернулся в Jobly с активной сессией.
5. При проверке email-flow зарегистрируйте тестовый адрес и нажмите ссылку подтверждения; затем проверьте ссылку «Забыли пароль?» и страницу `/reset-password`.

### Важное поведение при совпадении email

Jobly не прикрепляет новую социальную учётную запись к уже существующему пользователю только по совпадающему email. Это предотвращает случайное объединение аккаунтов. В таком случае используйте email/пароль. Если позже потребуется объединение существующих аккаунтов, его лучше добавить как отдельное действие в профиле после повторной аутентификации.

Пользовательские связи с провайдерами хранятся по паре `provider + subject`; сами access token не сохраняются.
