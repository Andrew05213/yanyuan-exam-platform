CREATE TABLE IF NOT EXISTS literature_reading_desks (user_id TEXT NOT NULL,work_id TEXT NOT NULL,revision INTEGER NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(user_id,work_id));
