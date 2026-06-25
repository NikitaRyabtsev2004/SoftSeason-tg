require('dotenv').config();
const express = require('express');
const cors = require('cors');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const nodemailer = require('nodemailer');
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const axios = require('axios');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors({ origin: '*', credentials: true }));
app.use(express.json());

const IMAGES_DIR = path.join(__dirname, 'images');
app.use('/images', express.static(IMAGES_DIR));

const db = new sqlite3.Database(path.join(__dirname, 'products.db'), err => {
    if (err) console.error('Ошибка подключения к базе:', err.message);
    else console.log('✅ Подключено к products.db');
});

// ---- SMTP ----
const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: parseInt(process.env.SMTP_PORT),
    secure: true,
    auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
    },
    tls: { rejectUnauthorized: false },
});

transporter.verify((error) => {
    if (error) console.error('❌ Ошибка SMTP:', error);
    else console.log('✅ SMTP готов');
});

// ---- Хранилище кодов и заказов ----
const codeStore = {};
const orderStore = {};

// ---- API Продукты (без изменений) ----
app.get('/api/categories', (req, res) => {
    db.all('SELECT DISTINCT category FROM products ORDER BY category ASC', [], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows.map(r => r.category).filter(Boolean));
    });
});

app.get('/api/products', (req, res) => {
    const category = req.query.category || null;
    const sort = req.query.sort || 'asc';
    const baseUrl = `${req.protocol}://${req.get('host')}`;
    let sql = 'SELECT * FROM products';
    const params = [];
    if (category) {
        sql += ' WHERE category = ?';
        params.push(category);
    }
    sql += ' ORDER BY price ' + (sort === 'desc' ? 'DESC' : 'ASC');
    db.all(sql, params, (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        const products = rows.map(item => {
            let imgs = [];
            let imgsM = [];
            try { imgs = JSON.parse(item.img.replace(/'/g, '"')); } catch { }
            try { imgsM = JSON.parse(item.imgM.replace(/'/g, '"')); } catch { }
            return {
                id: item.id,
                title: item.title,
                desc: item.desc,
                category: item.category,
                price: item.price,
                size: item.size,
                material: item.material,
                color: item.color,
                length: item.length,
                width: item.width,
                sleeve: item.sleeve,
                weight: item.weight,
                available: item.available,
                img: imgs.map(f => `${baseUrl}/images/${f}`),
                imgM: imgsM.map(f => `${baseUrl}/images/${f}`)[0] || null,
            };
        });
        res.json(products);
    });
});

app.get('/api/products/:id', (req, res) => {
    const baseUrl = `${req.protocol}://${req.get('host')}`;
    db.get('SELECT * FROM products WHERE id = ?', [req.params.id], (err, item) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!item) return res.status(404).json({ error: 'Товар не найден' });
        let imgs = [];
        let imgsM = [];
        try { imgs = JSON.parse(item.img.replace(/'/g, '"')); } catch { }
        try { imgsM = JSON.parse(item.imgM.replace(/'/g, '"')); } catch { }
        res.json({
            id: item.id,
            title: item.title,
            desc: item.desc,
            category: item.category,
            price: item.price,
            size: item.size,
            material: item.material,
            color: item.color,
            length: item.length,
            width: item.width,
            sleeve: item.sleeve,
            weight: item.weight,
            available: item.available,
            img: imgs.map(f => `${baseUrl}/images/${f}`),
            imgM: imgsM.map(f => `${baseUrl}/images/${f}`)[0] || null,
        });
    });
});

// ---- API Пользователи ----
app.post('/api/users/register', (req, res) => {
    const { telegramId, firstName, lastName, phone, email } = req.body;
    // Всегда храним telegram_id как строку
    const tid = String(telegramId || '');

    db.get('SELECT * FROM users WHERE telegram_id = ?', [tid], (err, user) => {
        if (err) return res.status(500).json({ error: err.message });

        if (user) {
            db.run(
                `UPDATE users SET
          first_name = ?, last_name = ?, phone = ?, email = ?, updated_at = CURRENT_TIMESTAMP
        WHERE telegram_id = ?`,
                [firstName, lastName, phone, email, tid],
                function(err) {
                    if (err) return res.status(500).json({ error: err.message });
                    res.json({ success: true, user: { ...user, first_name: firstName, last_name: lastName, phone, email } });
                }
            );
        } else {
            db.run(
                `INSERT INTO users (telegram_id, first_name, last_name, phone, email) VALUES (?, ?, ?, ?, ?)`,
                [tid, firstName, lastName, phone, email],
                function(err) {
                    if (err) return res.status(500).json({ error: err.message });
                    res.json({ success: true, user: { id: this.lastID, telegram_id: tid, first_name: firstName, last_name: lastName, phone, email } });
                }
            );
        }
    });
});

app.get('/api/users/:telegramId', (req, res) => {
    const tid = String(req.params.telegramId || '');
    db.get('SELECT * FROM users WHERE telegram_id = ?', [tid], (err, user) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!user) return res.status(404).json({ error: 'Пользователь не найден' });
        res.json(user);
    });
});

// Ищем заказы по telegram_id (а не по email)
app.get('/api/users/:telegramId/orders', (req, res) => {
    const tid = String(req.params.telegramId || '');
    db.all(
        'SELECT * FROM orders WHERE telegram_id = ? ORDER BY id DESC',
        [tid],
        (err, orders) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json(orders);
        }
    );
});

// ---- API Отправка кода (добавляем telegramId) ----
app.post('/api/send-code', async (req, res) => {
    const { email, name, phone, address, deliveryType, deliveryOption, middleName, items, total, telegramId } = req.body;

    if (!email) return res.status(400).json({ error: 'Email обязателен' });

    const code = crypto.randomInt(100000, 999999).toString();
    codeStore[email] = { code, expires: Date.now() + 5 * 60 * 1000 };

    const orderId = uuidv4();
    orderStore[orderId] = {
        email,
        name,
        phone,
        address,
        deliveryType,
        deliveryOption,
        middleName,
        items,
        total,
        telegramId: telegramId ? String(telegramId) : null, // сохраняем telegram_id как строку
        status: 'pending',
        createdAt: Date.now()
    };

    const mailOptions = {
        from: process.env.SMTP_FROM,
        to: email,
        subject: 'Код подтверждения заказа',
        html: `
      <h2>Подтверждение заказа</h2>
      <p>Здравствуйте, ${name || 'покупатель'}!</p>
      <p>Ваш код подтверждения для оформления заказа:</p>
      <h1 style="font-size: 32px; letter-spacing: 4px;">${code}</h1>
      <p>Код действителен 5 минут.</p>
      <p>Сумма заказа: ${(total || 0).toLocaleString('ru-RU')} ₽</p>
    `,
    };

    try {
        await transporter.sendMail(mailOptions);
        res.json({ success: true, orderId });
    } catch (err) {
        console.error('❌ Ошибка отправки письма:', err);
        res.status(500).json({ error: 'Не удалось отправить письмо: ' + err.message });
    }
});

// ---- API Подтверждение кода и создание платежа (без изменений) ----
app.post('/api/verify-code', async (req, res) => {
    const { email, code, orderId } = req.body;

    if (!email || !code) return res.status(400).json({ error: 'Email и код обязательны' });

    const record = codeStore[email];
    if (!record) return res.status(400).json({ error: 'Код не найден или истёк' });
    if (Date.now() > record.expires) {
        delete codeStore[email];
        return res.status(400).json({ error: 'Код истёк, запросите новый' });
    }
    if (record.code !== code) return res.status(400).json({ error: 'Неверный код' });

    delete codeStore[email];

    const orderData = orderStore[orderId];
    if (!orderData) return res.status(400).json({ error: 'Заказ не найден' });

    const idempotenceKey = uuidv4();

    try {
        const paymentResponse = await axios.post(
            'https://api.yookassa.ru/v3/payments',
            {
                amount: {
                    value: orderData.total.toFixed(2),
                    currency: 'RUB'
                },
                capture: true,
                confirmation: {
                    type: 'redirect',
                    return_url: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/payment-result?orderId=${orderId}`
                },
                description: `Заказ #${orderId.slice(0, 8)}`,
                metadata: {
                    orderId: orderId,
                    email: email
                }
            },
            {
                auth: {
                    username: process.env.SHOP_ID,
                    password: process.env.SECRET_KEY
                },
                headers: {
                    'Idempotence-Key': idempotenceKey,
                    'Content-Type': 'application/json'
                }
            }
        );

        const paymentId = paymentResponse.data.id;
        orderStore[orderId].paymentId = paymentId;
        orderStore[orderId].confirmationUrl = paymentResponse.data.confirmation.confirmation_url;

        db.run(
            `INSERT INTO PaymentHistory (paymentId, uniqueIdentifier, amount, description, status)
       VALUES (?, ?, ?, ?, ?)`,
            [
                paymentId,
                idempotenceKey,
                orderData.total,
                `Заказ #${orderId.slice(0, 8)}`,
                'pending'
            ],
            function(err) {
                if (err) console.error('Ошибка сохранения платежа:', err);
            }
        );

        // Сохраняем email в профиль пользователя
        if (orderData.telegramId && orderData.email) {
            db.run(
                `UPDATE users SET email = ?, phone = ? WHERE telegram_id = ?`,
                [String(orderData.email), String(orderData.phone || ''), String(orderData.telegramId)],
                function(err) {
                    if (err) console.error('Ошибка обновления email пользователя:', err);
                    else if (this.changes > 0) console.log(`✅ Данные пользователя ${orderData.telegramId} обновлены: email=${orderData.email}, phone=${orderData.phone}`);
                }
            );
        }

        res.json({
            success: true,
            paymentId: paymentId,
            confirmationUrl: paymentResponse.data.confirmation.confirmation_url
        });

    } catch (err) {
        console.error('❌ Ошибка создания платежа:', err.response?.data || err.message);
        res.status(500).json({
            error: 'Ошибка создания платежа: ' + (err.response?.data?.description || err.message)
        });
    }
});

// ---- Webhook для ЮKassa (с добавлением telegram_id) ----
app.post('/api/webhook/yookassa', async (req, res) => {
    const event = req.body;
    console.log('📦 Webhook получен:', event);

    if (event.object?.status === 'succeeded') {
        const paymentId = event.object.id;
        const metadata = event.object.metadata || {};
        const orderId = metadata.orderId;

        db.run(`UPDATE PaymentHistory SET status = 'succeeded' WHERE paymentId = ?`, [paymentId]);

        const orderData = orderStore[orderId];
        if (!orderData) {
            console.error('Заказ не найден:', orderId);
            return res.status(200).send('OK');
        }

        const { email, name, phone, address, deliveryType, deliveryOption, middleName, items, total, telegramId } = orderData;
        const firstName = name.split(' ')[0] || '';
        const lastName = name.split(' ').slice(1).join(' ') || '';
        const middle = middleName || '';

        // Формируем красивый список товаров
        const itemsList = items.map(i =>
            `${i.title} — ${i.size || '—'} × ${i.qty} шт. = ${(i.price * i.qty).toLocaleString('ru-RU')} ₽`
        ).join('\n');

        // Сохраняем заказ в БД
        db.run(
            `INSERT INTO orders 
            (user_email, items, items_json, total_price, delivery_type, delivery_option, address, phone, 
             first_name, last_name, middle_name, status, payment_id, description, telegram_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                email,
                JSON.stringify(items),
                JSON.stringify(items),           // items_json
                total,
                deliveryType || 'Доставка',
                deliveryOption || 'Стандартная',
                address || '',
                phone || '',
                firstName,
                lastName,
                middle,
                'paid',
                paymentId,
                `Заказ #${orderId.slice(0, 8)}`,
                telegramId || null
            ],
            function(err) {
                if (err) console.error('Ошибка создания заказа:', err);
                else console.log('✅ Заказ создан, ID:', this.lastID);
            }
        );

        // Отправляем письмо покупателю
        const mailOptions = {
            from: process.env.SMTP_FROM,
            to: email,
            subject: `✅ Заказ #${orderId.slice(0,8)} успешно оплачен`,
            html: `
                <h2>Спасибо за покупку в SoftSeason!</h2>
                <p>Ваш заказ успешно оплачен.</p>
                <h3>Состав заказа:</h3>
                <pre style="background:#f4f4f4;padding:12px;border-radius:8px;">${itemsList}</pre>
                <p><strong>Итого: ${total.toLocaleString('ru-RU')} ₽</strong></p>
                <p>Адрес доставки: ${address}</p>
                <p>Дата: ${new Date().toLocaleDateString('ru-RU')}</p>
                <hr>
                <p>С уважением,<br>Команда SoftSeason</p>
            `
        };

        try {
            await transporter.sendMail(mailOptions);
            console.log('✅ Письмо с подтверждением отправлено на', email);
        } catch (mailErr) {
            console.error('❌ Ошибка отправки письма:', mailErr);
        }

        delete orderStore[orderId];
    }
    else if (event.object?.status === 'canceled' || event.object?.status === 'failed') {
        const paymentId = event.object.id;
        db.run(`UPDATE PaymentHistory SET status = 'canceled' WHERE paymentId = ?`, [paymentId]);
    }

    res.status(200).send('OK');
});

// ---- API Получение заказа по paymentId (из PaymentHistory) ----
app.get('/api/order-by-payment/:paymentId', (req, res) => {
    const { paymentId } = req.params;

    db.get(
        `SELECT o.*, ph.status as payment_status, ph.paymentId as payment_id
         FROM orders o
         INNER JOIN PaymentHistory ph ON ph.paymentId = ?
         WHERE o.payment_id = ?
         LIMIT 1`,
        [paymentId, paymentId],
        (err, order) => {
            if (err) return res.status(500).json({ error: err.message });
            if (!order) {
                // If order not yet created, return payment info at least
                db.get(
                    'SELECT * FROM PaymentHistory WHERE paymentId = ?',
                    [paymentId],
                    (err, payment) => {
                        if (err) return res.status(500).json({ error: err.message });
                        if (!payment) return res.status(404).json({ error: 'Платёж не найден' });
                        return res.json({ payment, order: null, status: payment.status });
                    }
                );
            } else {
                res.json(order);
            }
        }
    );
});

// ---- API Получение заказов пользователя по telegram_id ----
app.get('/api/orders/by-telegram/:telegramId', (req, res) => {
    const tid = String(req.params.telegramId || '');

    db.all(
        `SELECT o.*, ph.status as payment_status
         FROM orders o
         LEFT JOIN PaymentHistory ph ON ph.paymentId = o.payment_id
         WHERE o.telegram_id = ?
         ORDER BY o.id DESC`,
        [tid],
        (err, orders) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json(orders);
        }
    );
});

// ---- API Получение одного заказа по ID (database id) с payment_status ----
app.get('/api/orders/:orderId', (req, res) => {
    const { orderId } = req.params;

    db.get(
        `SELECT o.*, ph.status as payment_status
         FROM orders o
         LEFT JOIN PaymentHistory ph ON ph.paymentId = o.payment_id
         WHERE o.id = ?`,
        [orderId],
        (err, order) => {
            if (err) return res.status(500).json({ error: err.message });
            if (!order) return res.status(404).json({ error: 'Заказ не найден' });
            res.json(order);
        }
    );
});

// ---- API Получение статуса платежа (без изменений) ----
app.get('/api/payment-status/:paymentId', (req, res) => {
    const { paymentId } = req.params;

    db.get(
        'SELECT * FROM PaymentHistory WHERE paymentId = ?',
        [paymentId],
        (err, payment) => {
            if (err) return res.status(500).json({ error: err.message });
            if (!payment) return res.status(404).json({ error: 'Платёж не найден' });
            res.json(payment);
        }
    );
});

// ---- API Проверка статуса платежа напрямую через ЮKassa по paymentId (с сохранением заказа) ----
app.get('/api/check-payment-by-id/:paymentId', async (req, res) => {
    const { paymentId } = req.params;
    try {
        const response = await axios.get(
            `https://api.yookassa.ru/v3/payments/${paymentId}`,
            {
                auth: {
                    username: process.env.SHOP_ID,
                    password: process.env.SECRET_KEY
                },
                headers: { 'Content-Type': 'application/json' }
            }
        );
        const yooStatus = response.data.status;
        console.log(`📊 check-payment-by-id: ${paymentId} => ${yooStatus}`);

        if (yooStatus === 'succeeded') {
            // Обновляем PaymentHistory
            await dbRunAsync(`UPDATE PaymentHistory SET status = 'succeeded' WHERE paymentId = ?`, [paymentId]);
            console.log('✅ PaymentHistory обновлён');

            // Ищем заказ в orderStore по paymentId
            let foundOrderId = null;
            let orderData = null;
            for (const [oid, data] of Object.entries(orderStore)) {
                if (data.paymentId === paymentId) {
                    foundOrderId = oid;
                    orderData = data;
                    break;
                }
            }

            if (orderData) {
                console.log(`📦 Найден заказ ${foundOrderId} в памяти, сохраняем в БД...`);
                const { email, name, phone, address, deliveryType, deliveryOption, middleName, items, total, telegramId } = orderData;
                const firstName = name ? name.split(' ')[0] || '' : '';
                const lastName = name ? name.split(' ').slice(1).join(' ') || '' : '';
                const middle = middleName || '';
                const itemsArray = Array.isArray(items) ? items : [];

                try {
                    const result = await dbRunAsync(
                        `INSERT INTO orders
                        (user_email, items, items_json, total_price, delivery_type, delivery_option, address, phone,
                         first_name, last_name, middle_name, status, payment_id, description, telegram_id)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                        [
                            String(email || ''),
                            JSON.stringify(itemsArray),
                            JSON.stringify(itemsArray),
                            Number(total) || 0,
                            String(deliveryType || 'Доставка'),
                            String(deliveryOption || 'Стандартная'),
                            String(address || ''),
                            String(phone || ''),
                            String(firstName),
                            String(lastName),
                            String(middle),
                            'paid',
                            String(paymentId),
                            `Заказ #${foundOrderId.slice(0, 8)}`,
                            telegramId ? String(telegramId) : null
                        ]
                    );
                    console.log(`✅ Заказ №${result.lastID} создан через check-payment-by-id!`);

                    // Обновляем данные пользователя
                    if (telegramId && email) {
                        try {
                            await dbRunAsync(
                                `UPDATE users SET email = ?, phone = ? WHERE telegram_id = ?`,
                                [String(email), String(phone || ''), String(telegramId)]
                            );
                            console.log(`✅ Данные пользователя ${telegramId} обновлены`);
                        } catch (e) {
                            console.error('Ошибка обновления пользователя:', e);
                        }
                    }

                    delete orderStore[foundOrderId];
                } catch (dbErr) {
                    console.error('❌ Ошибка сохранения заказа:', dbErr);
                }
            } else {
                // Проверяем, может заказ уже есть в БД
                try {
                    const existingOrder = await dbGetAsync(
                        'SELECT * FROM orders WHERE payment_id = ?', [paymentId]
                    );
                    if (existingOrder) {
                        console.log('✅ Заказ уже существует в БД');
                    } else {
                        console.log('⚠️ Заказ не найден в orderStore (возможно истекло время хранения)');
                    }
                } catch (e) {
                    console.error('Ошибка проверки заказа:', e);
                }
            }
        } else if (yooStatus === 'canceled') {
            await dbRunAsync(`UPDATE PaymentHistory SET status = 'canceled' WHERE paymentId = ?`, [paymentId]);
        }

        res.json({ status: yooStatus });
    } catch (err) {
        console.error('❌ Ошибка проверки платежа:', err.response?.data || err.message);
        res.status(500).json({ error: 'Ошибка проверки платежа' });
    }
});

// ---- API Получение статуса по orderId ----
app.get('/api/order-status/:orderId', (req, res) => {
    const { orderId } = req.params;
    const orderData = orderStore[orderId];

    // Сначала проверяем в БД (на случай если вебхук уже обработал заказ)
    db.get(
        'SELECT * FROM orders WHERE description = ?',
        [`Заказ #${orderId.slice(0, 8)}`],
        (err, order) => {
            if (err) return res.status(500).json({ error: err.message });
            if (order) {
                return res.json({ status: 'succeeded', order });
            }

            // Если заказ ещё в памяти - проверяем PaymentHistory
            if (orderData) {
                if (orderData.paymentId) {
                    db.get(
                        'SELECT status FROM PaymentHistory WHERE paymentId = ?',
                        [orderData.paymentId],
                        (err, payment) => {
                            if (err) return res.status(500).json({ error: err.message });
                            if (payment) {
                                return res.json({ status: payment.status });
                            }
                            res.json({ status: 'pending' });
                        }
                    );
                } else {
                    res.json({ status: 'pending' });
                }
            } else {
                // Заказ не в памяти (уже обработан вебхуком и удалён)
                // Проверяем PaymentHistory по всем платежам
                db.get(
                    'SELECT status FROM PaymentHistory WHERE description = ? ORDER BY id DESC LIMIT 1',
                    [`Заказ #${orderId.slice(0, 8)}`],
                    (err, payment) => {
                        if (err) return res.status(500).json({ error: err.message });
                        if (payment) {
                            return res.json({ status: payment.status });
                        }
                        res.json({ status: 'pending' });
                    }
                );
            }
        }
    );
});

// ---- API Проверка статуса платежа напрямую через ЮKassa (с обработкой) ----
// Вспомогательная функция для db.run с Promise
function dbRunAsync(sql, params) {
    return new Promise((resolve, reject) => {
        db.run(sql, params, function(err) {
            if (err) reject(err);
            else resolve(this);
        });
    });
}

function dbGetAsync(sql, params) {
    return new Promise((resolve, reject) => {
        db.get(sql, params, (err, row) => {
            if (err) reject(err);
            else resolve(row);
        });
    });
}

app.get('/api/check-payment-yookassa/:orderId', async (req, res) => {
    const { orderId } = req.params;
    const orderData = orderStore[orderId];
    console.log(`🔍 Прямая проверка платежа для заказа ${orderId}`);

    // Если заказ уже удалён из памяти - проверяем в БД
    if (!orderData || !orderData.paymentId) {
        try {
            const dbOrder = await dbGetAsync(
                'SELECT * FROM orders WHERE description = ?',
                [`Заказ #${orderId.slice(0, 8)}`]
            );
            if (dbOrder) {
                console.log('✅ Заказ уже есть в БД');
                return res.json({ status: 'succeeded', order: dbOrder });
            }
        } catch (e) {
            console.error('Ошибка поиска заказа в БД:', e);
        }
        console.log('❌ Заказ не найден в памяти и в БД');
        return res.status(404).json({ error: 'Заказ не найден или уже обработан' });
    }

    try {
        console.log(`💰 Проверяем платёж ${orderData.paymentId} через ЮKassa...`);
        const response = await axios.get(
            `https://api.yookassa.ru/v3/payments/${orderData.paymentId}`,
            {
                auth: {
                    username: process.env.SHOP_ID,
                    password: process.env.SECRET_KEY
                },
                headers: { 'Content-Type': 'application/json' }
            }
        );

        const yooStatus = response.data.status;
        console.log(`📊 Статус платежа в ЮKassa: ${yooStatus}`);

        if (yooStatus === 'succeeded') {
            // Платёж успешен - сохраняем заказ в БД ДО отправки ответа
            const { email, name, phone, address, deliveryType, deliveryOption, middleName, items, total, telegramId } = orderData;
            const firstName = name ? name.split(' ')[0] || '' : '';
            const lastName = name ? name.split(' ').slice(1).join(' ') || '' : '';
            const middle = middleName || '';

            // Проверяем, что items - массив
            const itemsArray = Array.isArray(items) ? items : [];

            try {
                console.log('💾 Сохраняем заказ в БД...');
                const result = await dbRunAsync(
                    `INSERT INTO orders
                    (user_email, items, items_json, total_price, delivery_type, delivery_option, address, phone,
                     first_name, last_name, middle_name, status, payment_id, description, telegram_id)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        String(email || ''),
                        JSON.stringify(itemsArray),
                        JSON.stringify(itemsArray),
                        Number(total) || 0,
                        String(deliveryType || 'Доставка'),
                        String(deliveryOption || 'Стандартная'),
                        String(address || ''),
                        String(phone || ''),
                        String(firstName),
                        String(lastName),
                        String(middle),
                        'paid',
                        String(orderData.paymentId),
                        `Заказ #${orderId.slice(0, 8)}`,
                        telegramId ? String(telegramId) : null
                    ]
                );
                
                console.log(`✅ Заказ №${result.lastID} создан успешно!`);

                // Обновляем PaymentHistory
                await dbRunAsync(
                    `UPDATE PaymentHistory SET status = 'succeeded' WHERE paymentId = ?`,
                    [orderData.paymentId]
                );
                console.log('✅ PaymentHistory обновлён');

                // Обновляем email пользователя
                if (telegramId && email) {
                    try {
                        const updateResult = await dbRunAsync(
                            `UPDATE users SET email = ?, phone = ? WHERE telegram_id = ?`,
                            [String(email), String(phone || ''), String(telegramId)]
                        );
                        if (updateResult.changes > 0) {
                            console.log(`✅ Данные пользователя ${telegramId} обновлены: email=${email}, phone=${phone}`);
                        }
                    } catch (e) {
                        console.error('Ошибка обновления пользователя:', e);
                    }
                }

                // Отправляем письмо (не блокируем ответ)
                const itemsList = itemsArray.map(i =>
                    `${i.title || '—'} — ${i.size || '—'} × ${i.qty || 1} шт. = ${((i.price || 0) * (i.qty || 1)).toLocaleString('ru-RU')} ₽`
                ).join('\n');

                const mailOptions = {
                    from: process.env.SMTP_FROM,
                    to: email,
                    subject: `✅ Заказ #${orderId.slice(0,8)} успешно оплачен`,
                    html: `
                        <h2>Спасибо за покупку в SoftSeason!</h2>
                        <p>Ваш заказ успешно оплачен.</p>
                        <h3>Состав заказа:</h3>
                        <pre style="background:#f4f4f4;padding:12px;border-radius:8px;">${itemsList}</pre>
                        <p><strong>Итого: ${(total || 0).toLocaleString('ru-RU')} ₽</strong></p>
                        <p>Адрес доставки: ${address || '—'}</p>
                        <p>Дата: ${new Date().toLocaleDateString('ru-RU')}</p>
                        <hr>
                        <p>С уважением,<br>Команда SoftSeason</p>
                    `
                };
                transporter.sendMail(mailOptions).catch(e => console.error('❌ Ошибка отправки письма:', e));

                delete orderStore[orderId];
                console.log('✅ Заказ обработан, память очищена');

                return res.json({ status: 'succeeded', paymentId: orderData.paymentId });

            } catch (dbErr) {
                console.error('❌ Ошибка сохранения заказа в БД:', dbErr);
                return res.status(500).json({
                    status: 'error',
                    error: 'Ошибка сохранения заказа: ' + dbErr.message
                });
            }
        } else if (yooStatus === 'canceled') {
            try {
                await dbRunAsync(
                    `UPDATE PaymentHistory SET status = 'canceled' WHERE paymentId = ?`,
                    [orderData.paymentId]
                );
                console.log('❌ Платёж отменён');
            } catch (e) {
                console.error('Ошибка обновления PaymentHistory:', e);
            }
            return res.json({ status: 'canceled', paymentId: orderData.paymentId });
        } else {
            // pending или другой статус
            console.log(`⏳ Статус платежа: ${yooStatus}`);
            return res.json({ status: yooStatus, paymentId: orderData.paymentId });
        }
    } catch (err) {
        console.error('❌ Ошибка проверки платежа в ЮKassa:', err.response?.data || err.message);
        res.status(500).json({ error: 'Ошибка проверки платежа' });
    }
});

// ---- API Проверка заказа по email (можно оставить) ----
app.get('/api/orders/check/:email', (req, res) => {
    db.all(
        'SELECT * FROM orders WHERE user_email = ? ORDER BY id DESC',
        [req.params.email],
        (err, orders) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json(orders);
        }
    );
});

const TELEGRAM_TOKEN = process.env.TG_TOKEN
const BOT_WEBHOOK_URL = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/api/bot/webhook`;

// Установка webhook (выполнится один раз при старте)
const setBotWebhook = async () => {
    try {
        await axios.post(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/setWebhook`, {
            url: BOT_WEBHOOK_URL,
            allowed_updates: ['message']
        });
        console.log('✅ Telegram Bot Webhook установлен');
    } catch (err) {
        console.error('❌ Ошибка установки webhook:', err.message);
    }
};

// Вызываем при старте
setBotWebhook();

// Обработка сообщений от бота
app.post('/api/bot/webhook', async (req, res) => {
    const update = req.body;

    if (update.message?.contact) {
        const contact = update.message.contact;
        const telegramId = String(contact.user_id || update.message.from.id || '');

        if (telegramId) {
            try {
                db.run(
                    `UPDATE users SET phone = ? WHERE telegram_id = ?`,
                    [contact.phone_number, telegramId],
                    function(err) {
                        if (err) {
                            console.error('Ошибка обновления телефона:', err);
                        } else if (this.changes > 0) {
                            console.log(`✅ Номер ${contact.phone_number} сохранён для пользователя ${telegramId}`);
                        } else {
                            console.log(`⚠️ Пользователь ${telegramId} не найден в БД для сохранения номера`);
                        }
                    }
                );

                // Отправляем подтверждение пользователю
                const chatId = update.message.chat.id;
                const maskedPhone = contact.phone_number.length > 4
                    ? contact.phone_number.slice(0, contact.phone_number.length - 4).replace(/\d/g, '*') + contact.phone_number.slice(-4)
                    : contact.phone_number;
                await axios.post(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/sendMessage`, {
                    chat_id: chatId,
                    text: `✅ Номер телефона ${maskedPhone} сохранён в вашем профиле!`
                });
            } catch (e) {
                console.error('Ошибка обработки контакта:', e);
            }
        }
    }

    res.status(200).send('OK');
});

app.listen(PORT, () => console.log(`🚀 Сервер запущен на http://localhost:${PORT}`));