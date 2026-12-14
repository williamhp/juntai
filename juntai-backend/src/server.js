const express = require('express');
const cors = require('cors');
const db = require('./db');

async function initializePresenceTable() {
    await db.query(`
        CREATE TABLE IF NOT EXISTS user_presence (
            user_id INT NOT NULL,
            last_seen TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (user_id),
            KEY idx_user_presence_last_seen (last_seen)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
}

async function initializeFriendRequestsTable() {
    await db.query(`
        CREATE TABLE IF NOT EXISTS friend_requests (
            id INT NOT NULL AUTO_INCREMENT,
            user_low INT NOT NULL,
            user_high INT NOT NULL,
            sender_id INT NOT NULL,
            recipient_id INT NOT NULL,
            status ENUM('pending', 'accepted', 'declined') NOT NULL DEFAULT 'pending',
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            recipient_read_at TIMESTAMP NULL DEFAULT NULL,
            sender_read_at TIMESTAMP NULL DEFAULT NULL,
            PRIMARY KEY (id),
            UNIQUE KEY uq_friend_requests_pair (user_low, user_high),
            KEY idx_friend_requests_recipient (recipient_id, status),
            KEY idx_friend_requests_sender (sender_id, status)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
}

async function initializeDirectMessagesTable() {
    await db.query(`
        CREATE TABLE IF NOT EXISTS direct_messages (
            id BIGINT NOT NULL AUTO_INCREMENT,
            sender_id INT NOT NULL,
            recipient_id INT NOT NULL,
            message_text VARCHAR(2000) NOT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            read_at TIMESTAMP NULL DEFAULT NULL,
            PRIMARY KEY (id),
            KEY idx_direct_messages_sender_recipient (sender_id, recipient_id, created_at),
            KEY idx_direct_messages_recipient_sender (recipient_id, sender_id, created_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
}

async function initializeNotificationsTable() {
    await db.query(`
        CREATE TABLE IF NOT EXISTS notifications (
            id BIGINT NOT NULL AUTO_INCREMENT,
            recipient_id INT NOT NULL,
            actor_id INT NOT NULL,
            type VARCHAR(20) NOT NULL,
            title VARCHAR(100) NOT NULL,
            message VARCHAR(500) NOT NULL,
            path VARCHAR(200) NOT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            read_at TIMESTAMP NULL DEFAULT NULL,
            PRIMARY KEY (id),
            KEY idx_notifications_recipient_created (recipient_id, created_at, id),
            KEY idx_notifications_actor_created (actor_id, created_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
}

async function initializeFeedPostsTable() {
    await db.query(`
        CREATE TABLE IF NOT EXISTS feed_posts (
            author_id INT NOT NULL,
            client_id VARCHAR(80) NOT NULL,
            content VARCHAR(2000) NOT NULL DEFAULT '',
            mood_emoji VARCHAR(16) NULL,
            mood_label VARCHAR(50) NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (author_id, client_id),
            KEY idx_feed_posts_created_at (created_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    await db.query(`
        CREATE TABLE IF NOT EXISTS feed_post_attachments (
            author_id INT NOT NULL,
            post_client_id VARCHAR(80) NOT NULL,
            attachment_id VARCHAR(80) NOT NULL,
            type ENUM('photo', 'video', 'music') NOT NULL,
            name VARCHAR(180) NOT NULL,
            mime_type VARCHAR(40) NOT NULL,
            uploaded TINYINT(1) NOT NULL DEFAULT 0,
            PRIMARY KEY (author_id, post_client_id, attachment_id),
            KEY idx_feed_attachments_post (author_id, post_client_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    await db.query(`
        CREATE TABLE IF NOT EXISTS feed_media (
            author_id INT NOT NULL,
            post_client_id VARCHAR(80) NOT NULL,
            attachment_id VARCHAR(80) NOT NULL,
            media_data MEDIUMBLOB NOT NULL,
            PRIMARY KEY (author_id, post_client_id, attachment_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
}

const app = express();
app.use(cors());
app.use(express.json());
app.use('/api', require('./routes/userRoutes'));
app.use('/api', require('./routes/friendRoutes'));
app.use('/api', require('./routes/messageRoutes'));
app.use('/api', require('./routes/notificationRoutes'));
app.use('/api', require('./routes/feedRoutes'));

app.get('/api/health', async (req, res) => {
    try {
        await db.query('SELECT 1');
        res.status(200).json({ status: 'ok' });
    } catch {
        res.status(503).json({ status: 'unavailable' });
    }
});

async function startServer() {
    try {
        await db.query('SELECT 1');
        await initializePresenceTable();
        await initializeFriendRequestsTable();
        await initializeDirectMessagesTable();
        await initializeNotificationsTable();
        await initializeFeedPostsTable();
        console.log('✅ Conectado ao TiDB.');

        const port = process.env.PORT || 3000;
        app.listen(port, () => {
            console.log(`🚀 Servidor rodando na porta ${port}`);
        });
    } catch (error) {
        console.error('❌ Não foi possível conectar ao TiDB:', error.message);
        await db.end();
        process.exitCode = 1;
    }
}

startServer();