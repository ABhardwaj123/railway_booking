DROP TABLE IF EXISTS users , trains , runs, bookings CASCADE;

-- GENERATED ALWAYS AS IDENTITY automatically generates an id for each row
CREATE TABLE users(
    id INT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    name VARCHAR NOT NULL,
    email VARCHAR UNIQUE NOT NULL,
    password_hash VARCHAR NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE trains(
    id INT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    train_number TEXT UNIQUE NOT NULL,
    name VARCHAR NOT NULL,
    source_station VARCHAR NOT NULL,
    destination_station VARCHAR NOT NULL
);

-- one train on one calendar day
CREATE TABLE runs(
    id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    train_id INT NOT NULL REFERENCES trains(id),
    run_date DATE NOT NULL,
    total_seats INT NOT NULL CHECK (total_seats > 0),
    UNIQUE (train_id , run_date)
);

-- TZ in TIMESTAMPTZ stores date and time with timezone awareness
CREATE TABLE bookings(
    id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(id),
    run_id INT NOT NULL REFERENCES runs(id),
    status VARCHAR NOT NULL CHECK(status in ('CONFIRMED' , 'WAITLISTED' , 'CANCELLED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- <> is not equal to
CREATE UNIQUE INDEX one_active_booking_per_user_run
ON bookings(user_id , run_id)
WHERE status <> 'CANCELLED';