
-- ============================================================
-- OPPORTUNITY CONNECT
-- COMPLETE DATABASE SCHEMA
-- MySQL 8.0+
-- Version 2.0
-- 57 TABLES
-- ============================================================

SET NAMES utf8mb4;

-- ============================================================
-- 1. USERS AND SECURITY (8 TABLES)
-- ============================================================

CREATE TABLE users (
    user_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    full_name VARCHAR(150) NOT NULL,
    email VARCHAR(190) NOT NULL UNIQUE,
    phone VARCHAR(30) UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    account_status ENUM('active','pending','suspended','disabled')
        DEFAULT 'pending',
    email_verified_at DATETIME NULL,
    phone_verified_at DATETIME NULL,
    last_login_at DATETIME NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE user_profiles (
    profile_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL UNIQUE,
    bio TEXT,
    profile_photo VARCHAR(500),
    country VARCHAR(100) DEFAULT 'Kenya',
    county VARCHAR(100),
    town VARCHAR(100),
    website VARCHAR(255),
    linkedin_url VARCHAR(255),
    education_level VARCHAR(150),
    professional_field VARCHAR(150),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(user_id)
        ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE roles (
    role_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    role_name VARCHAR(50) NOT NULL UNIQUE,
    description VARCHAR(255)
) ENGINE=InnoDB;

CREATE TABLE user_roles (
    user_role_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    role_id INT UNSIGNED NOT NULL,
    assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY unique_user_role (user_id,role_id),
    FOREIGN KEY (user_id) REFERENCES users(user_id)
        ON DELETE CASCADE,
    FOREIGN KEY (role_id) REFERENCES roles(role_id)
) ENGINE=InnoDB;

CREATE TABLE user_sessions (
    session_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    session_token_hash VARCHAR(255) NOT NULL UNIQUE,
    ip_address VARCHAR(45),
    user_agent TEXT,
    expires_at DATETIME NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(user_id)
        ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE email_verifications (
    verification_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    token_hash VARCHAR(255) NOT NULL UNIQUE,
    expires_at DATETIME NOT NULL,
    verified_at DATETIME NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(user_id)
        ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE password_resets (
    reset_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    token_hash VARCHAR(255) NOT NULL UNIQUE,
    expires_at DATETIME NOT NULL,
    used_at DATETIME NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(user_id)
        ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE login_attempts (
    attempt_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(190),
    ip_address VARCHAR(45),
    successful BOOLEAN DEFAULT FALSE,
    attempted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_login_email (email),
    INDEX idx_login_ip (ip_address)
) ENGINE=InnoDB;


-- ============================================================
-- 2. PUBLISHERS AND ORGANISATIONS (7 TABLES)
-- ============================================================

CREATE TABLE organisations (
    organisation_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    organisation_name VARCHAR(200) NOT NULL,
    organisation_type ENUM(
        'company','ngo','government','school',
        'university','agency','foundation','other'
    ) DEFAULT 'other',
    registration_number VARCHAR(150),
    description TEXT,
    logo_url VARCHAR(500),
    website VARCHAR(255),
    email VARCHAR(190),
    phone VARCHAR(30),
    country VARCHAR(100) DEFAULT 'Kenya',
    county VARCHAR(100),
    address TEXT,
    created_by BIGINT UNSIGNED NOT NULL,
    verification_status ENUM(
        'unverified','pending','verified','rejected'
    ) DEFAULT 'unverified',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (created_by) REFERENCES users(user_id)
) ENGINE=InnoDB;

CREATE TABLE organisation_members (
    organisation_member_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    organisation_id BIGINT UNSIGNED NOT NULL,
    user_id BIGINT UNSIGNED NOT NULL,
    member_role ENUM('owner','admin','editor','member')
        DEFAULT 'member',
    membership_status ENUM('pending','active','suspended')
        DEFAULT 'pending',
    joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY unique_org_member (organisation_id,user_id),
    FOREIGN KEY (organisation_id)
        REFERENCES organisations(organisation_id) ON DELETE CASCADE,
    FOREIGN KEY (user_id)
        REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE organisation_verifications (
    verification_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    organisation_id BIGINT UNSIGNED NOT NULL,
    document_url VARCHAR(500) NOT NULL,
    document_type VARCHAR(100),
    review_status ENUM('pending','approved','rejected')
        DEFAULT 'pending',
    reviewed_by BIGINT UNSIGNED NULL,
    reviewed_at DATETIME NULL,
    review_notes TEXT,
    submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (organisation_id)
        REFERENCES organisations(organisation_id) ON DELETE CASCADE,
    FOREIGN KEY (reviewed_by)
        REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE publisher_profiles (
    publisher_profile_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL UNIQUE,
    publisher_type ENUM('individual','organisation') NOT NULL,
    organisation_id BIGINT UNSIGNED NULL,
    display_name VARCHAR(200),
    description TEXT,
    verification_status ENUM(
        'unverified','pending','verified','rejected'
    ) DEFAULT 'unverified',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(user_id)
        ON DELETE CASCADE,
    FOREIGN KEY (organisation_id)
        REFERENCES organisations(organisation_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE publisher_documents (
    document_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    publisher_profile_id BIGINT UNSIGNED NOT NULL,
    document_type VARCHAR(100) NOT NULL,
    document_url VARCHAR(500) NOT NULL,
    verification_status ENUM('pending','approved','rejected')
        DEFAULT 'pending',
    uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (publisher_profile_id)
        REFERENCES publisher_profiles(publisher_profile_id)
        ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE sectors (
    sector_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    sector_name VARCHAR(150) NOT NULL UNIQUE,
    description TEXT,
    is_active BOOLEAN DEFAULT TRUE
) ENGINE=InnoDB;

CREATE TABLE categories (
    category_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    category_name VARCHAR(150) NOT NULL,
    parent_category_id INT UNSIGNED NULL,
    description TEXT,
    is_active BOOLEAN DEFAULT TRUE,
    UNIQUE KEY unique_category_parent (
        category_name,parent_category_id
    ),
    FOREIGN KEY (parent_category_id)
        REFERENCES categories(category_id) ON DELETE SET NULL
) ENGINE=InnoDB;


-- ============================================================
-- 3. OPPORTUNITIES (11 TABLES)
-- ============================================================

CREATE TABLE opportunities (
    opportunity_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    publisher_user_id BIGINT UNSIGNED NOT NULL,
    organisation_id BIGINT UNSIGNED NULL,
    category_id INT UNSIGNED NOT NULL,
    sector_id INT UNSIGNED NULL,
    title VARCHAR(255) NOT NULL,
    slug VARCHAR(300) NOT NULL UNIQUE,
    opportunity_type ENUM(
        'job','internship','scholarship','volunteering',
        'fellowship','grant','tender','training',
        'competition','event','other'
    ) NOT NULL,
    summary TEXT,
    application_method ENUM(
        'platform','external_link','email','physical'
    ) DEFAULT 'platform',
    application_url VARCHAR(1000),
    application_email VARCHAR(190),
    application_deadline DATETIME NULL,
    publication_status ENUM(
        'draft','pending_review','published',
        'rejected','closed','archived'
    ) DEFAULT 'draft',
    is_featured BOOLEAN DEFAULT FALSE,
    country VARCHAR(100) DEFAULT 'Kenya',
    published_at DATETIME NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_opportunity_status (publication_status),
    INDEX idx_opportunity_deadline (application_deadline),
    INDEX idx_opportunity_category (category_id),
    FOREIGN KEY (publisher_user_id) REFERENCES users(user_id),
    FOREIGN KEY (organisation_id)
        REFERENCES organisations(organisation_id) ON DELETE SET NULL,
    FOREIGN KEY (category_id) REFERENCES categories(category_id),
    FOREIGN KEY (sector_id)
        REFERENCES sectors(sector_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE opportunity_details (
    detail_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    opportunity_id BIGINT UNSIGNED NOT NULL UNIQUE,
    full_description LONGTEXT NOT NULL,
    responsibilities TEXT,
    qualifications TEXT,
    how_to_apply TEXT,
    additional_information TEXT,
    FOREIGN KEY (opportunity_id)
        REFERENCES opportunities(opportunity_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE opportunity_locations (
    location_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    opportunity_id BIGINT UNSIGNED NOT NULL,
    country VARCHAR(100) DEFAULT 'Kenya',
    county VARCHAR(100),
    town VARCHAR(100),
    address TEXT,
    work_arrangement ENUM(
        'onsite','remote','hybrid','not_applicable'
    ) DEFAULT 'not_applicable',
    FOREIGN KEY (opportunity_id)
        REFERENCES opportunities(opportunity_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE opportunity_media (
    media_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    opportunity_id BIGINT UNSIGNED NOT NULL,
    media_type ENUM('image','document','video') DEFAULT 'image',
    media_url VARCHAR(1000) NOT NULL,
    display_order INT DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (opportunity_id)
        REFERENCES opportunities(opportunity_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE opportunity_requirements (
    requirement_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    opportunity_id BIGINT UNSIGNED NOT NULL,
    requirement_text TEXT NOT NULL,
    FOREIGN KEY (opportunity_id)
        REFERENCES opportunities(opportunity_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE opportunity_benefits (
    benefit_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    opportunity_id BIGINT UNSIGNED NOT NULL,
    benefit_text TEXT NOT NULL,
    FOREIGN KEY (opportunity_id)
        REFERENCES opportunities(opportunity_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE tags (
    tag_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    tag_name VARCHAR(100) NOT NULL UNIQUE
) ENGINE=InnoDB;

CREATE TABLE opportunity_tags (
    opportunity_id BIGINT UNSIGNED NOT NULL,
    tag_id BIGINT UNSIGNED NOT NULL,
    PRIMARY KEY (opportunity_id,tag_id),
    FOREIGN KEY (opportunity_id)
        REFERENCES opportunities(opportunity_id) ON DELETE CASCADE,
    FOREIGN KEY (tag_id)
        REFERENCES tags(tag_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE opportunity_views (
    view_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    opportunity_id BIGINT UNSIGNED NOT NULL,
    user_id BIGINT UNSIGNED NULL,
    ip_address VARCHAR(45),
    viewed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (opportunity_id)
        REFERENCES opportunities(opportunity_id) ON DELETE CASCADE,
    FOREIGN KEY (user_id)
        REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE opportunity_status_history (
    history_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    opportunity_id BIGINT UNSIGNED NOT NULL,
    previous_status VARCHAR(50),
    new_status VARCHAR(50) NOT NULL,
    changed_by BIGINT UNSIGNED NULL,
    change_reason TEXT,
    changed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (opportunity_id)
        REFERENCES opportunities(opportunity_id) ON DELETE CASCADE,
    FOREIGN KEY (changed_by)
        REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE opportunity_edit_history (
    edit_history_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    opportunity_id BIGINT UNSIGNED NOT NULL,
    edited_by BIGINT UNSIGNED NULL,
    previous_data JSON,
    updated_data JSON,
    edited_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (opportunity_id)
        REFERENCES opportunities(opportunity_id) ON DELETE CASCADE,
    FOREIGN KEY (edited_by)
        REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;


-- ============================================================
-- 4. APPLICATIONS (7 TABLES)
-- ============================================================

CREATE TABLE application_forms (
    form_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    opportunity_id BIGINT UNSIGNED NOT NULL UNIQUE,
    form_title VARCHAR(200),
    instructions TEXT,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (opportunity_id)
        REFERENCES opportunities(opportunity_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE application_questions (
    question_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    form_id BIGINT UNSIGNED NOT NULL,
    question_text TEXT NOT NULL,
    question_type ENUM(
        'short_text','long_text','number','date',
        'single_choice','multiple_choice','file','email'
    ) NOT NULL,
    options JSON NULL,
    is_required BOOLEAN DEFAULT FALSE,
    display_order INT DEFAULT 0,
    FOREIGN KEY (form_id)
        REFERENCES application_forms(form_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE applications (
    application_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    opportunity_id BIGINT UNSIGNED NOT NULL,
    applicant_user_id BIGINT UNSIGNED NOT NULL,
    form_id BIGINT UNSIGNED NULL,
    application_reference VARCHAR(60) NOT NULL UNIQUE,
    application_status ENUM(
        'submitted','under_review','shortlisted',
        'successful','unsuccessful','withdrawn'
    ) DEFAULT 'submitted',
    cover_letter TEXT,
    submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY unique_applicant_opportunity (
        opportunity_id,applicant_user_id
    ),
    INDEX idx_application_status (application_status),
    FOREIGN KEY (opportunity_id)
        REFERENCES opportunities(opportunity_id),
    FOREIGN KEY (applicant_user_id)
        REFERENCES users(user_id),
    FOREIGN KEY (form_id)
        REFERENCES application_forms(form_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE application_answers (
    answer_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    application_id BIGINT UNSIGNED NOT NULL,
    question_id BIGINT UNSIGNED NOT NULL,
    answer_text LONGTEXT,
    answer_json JSON NULL,
    FOREIGN KEY (application_id)
        REFERENCES applications(application_id) ON DELETE CASCADE,
    FOREIGN KEY (question_id)
        REFERENCES application_questions(question_id) ON DELETE CASCADE,
    UNIQUE KEY unique_application_question (
        application_id,question_id
    )
) ENGINE=InnoDB;

CREATE TABLE application_documents (
    document_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    application_id BIGINT UNSIGNED NOT NULL,
    document_name VARCHAR(255) NOT NULL,
    document_type VARCHAR(100),
    document_url VARCHAR(1000) NOT NULL,
    uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (application_id)
        REFERENCES applications(application_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE application_status_history (
    history_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    application_id BIGINT UNSIGNED NOT NULL,
    previous_status VARCHAR(50),
    new_status VARCHAR(50) NOT NULL,
    changed_by BIGINT UNSIGNED NULL,
    notes TEXT,
    changed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (application_id)
        REFERENCES applications(application_id) ON DELETE CASCADE,
    FOREIGN KEY (changed_by)
        REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE application_notes (
    note_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    application_id BIGINT UNSIGNED NOT NULL,
    author_user_id BIGINT UNSIGNED NOT NULL,
    note_text TEXT NOT NULL,
    visibility ENUM('internal','applicant_visible')
        DEFAULT 'internal',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (application_id)
        REFERENCES applications(application_id) ON DELETE CASCADE,
    FOREIGN KEY (author_user_id) REFERENCES users(user_id)
) ENGINE=InnoDB;


-- ============================================================
-- 5. ENGAGEMENT (8 TABLES)
-- ============================================================

CREATE TABLE comments (
    comment_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    opportunity_id BIGINT UNSIGNED NOT NULL,
    user_id BIGINT UNSIGNED NOT NULL,
    parent_comment_id BIGINT UNSIGNED NULL,
    comment_text TEXT NOT NULL,
    moderation_status ENUM(
        'visible','hidden','pending','removed'
    ) DEFAULT 'visible',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (opportunity_id)
        REFERENCES opportunities(opportunity_id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(user_id),
    FOREIGN KEY (parent_comment_id)
        REFERENCES comments(comment_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE comment_reactions (
    reaction_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    comment_id BIGINT UNSIGNED NOT NULL,
    user_id BIGINT UNSIGNED NOT NULL,
    reaction_type ENUM('like','helpful','support') DEFAULT 'like',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY unique_comment_reaction (
        comment_id,user_id,reaction_type
    ),
    FOREIGN KEY (comment_id)
        REFERENCES comments(comment_id) ON DELETE CASCADE,
    FOREIGN KEY (user_id)
        REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE opportunity_likes (
    like_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    opportunity_id BIGINT UNSIGNED NOT NULL,
    user_id BIGINT UNSIGNED NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY unique_opportunity_like (opportunity_id,user_id),
    FOREIGN KEY (opportunity_id)
        REFERENCES opportunities(opportunity_id) ON DELETE CASCADE,
    FOREIGN KEY (user_id)
        REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE opportunity_shares (
    share_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    opportunity_id BIGINT UNSIGNED NOT NULL,
    user_id BIGINT UNSIGNED NULL,
    platform VARCHAR(50),
    shared_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (opportunity_id)
        REFERENCES opportunities(opportunity_id) ON DELETE CASCADE,
    FOREIGN KEY (user_id)
        REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE saved_opportunities (
    saved_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    opportunity_id BIGINT UNSIGNED NOT NULL,
    saved_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY unique_saved_opportunity (user_id,opportunity_id),
    FOREIGN KEY (user_id)
        REFERENCES users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (opportunity_id)
        REFERENCES opportunities(opportunity_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE follows (
    follow_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    follower_user_id BIGINT UNSIGNED NOT NULL,
    followed_user_id BIGINT UNSIGNED NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY unique_follow (
        follower_user_id,followed_user_id
    ),
    CHECK (follower_user_id <> followed_user_id),
    FOREIGN KEY (follower_user_id)
        REFERENCES users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (followed_user_id)
        REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE search_history (
    search_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NULL,
    search_query VARCHAR(500) NOT NULL,
    filters JSON NULL,
    searched_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id)
        REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE user_activity (
    activity_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    activity_type VARCHAR(100) NOT NULL,
    description TEXT,
    related_entity_type VARCHAR(100),
    related_entity_id BIGINT UNSIGNED NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_user_activity (user_id,created_at),
    FOREIGN KEY (user_id)
        REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;


-- ============================================================
-- 6. NOTIFICATIONS (4 TABLES)
-- ============================================================

CREATE TABLE notifications (
    notification_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    notification_type VARCHAR(100),
    related_entity_type VARCHAR(100),
    related_entity_id BIGINT UNSIGNED NULL,
    is_read BOOLEAN DEFAULT FALSE,
    read_at DATETIME NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_user_notifications (
        user_id,is_read,created_at
    ),
    FOREIGN KEY (user_id)
        REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE notification_preferences (
    preference_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL UNIQUE,
    email_notifications BOOLEAN DEFAULT TRUE,
    platform_notifications BOOLEAN DEFAULT TRUE,
    application_updates BOOLEAN DEFAULT TRUE,
    opportunity_alerts BOOLEAN DEFAULT TRUE,
    marketing_emails BOOLEAN DEFAULT FALSE,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id)
        REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE email_logs (
    email_log_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NULL,
    recipient_email VARCHAR(190) NOT NULL,
    subject VARCHAR(255) NOT NULL,
    email_type VARCHAR(100),
    delivery_status ENUM('queued','sent','failed')
        DEFAULT 'queued',
    provider_message_id VARCHAR(255),
    error_message TEXT,
    sent_at DATETIME NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id)
        REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE push_subscriptions (
    push_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    endpoint TEXT NOT NULL,
    p256dh_key VARCHAR(255) NOT NULL,
    auth_key VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id)
        REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;


-- ============================================================
-- 7. MODERATION AND ADMINISTRATION (4 TABLES)
-- ============================================================

CREATE TABLE reports (
    report_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    reporter_user_id BIGINT UNSIGNED NOT NULL,
    target_type ENUM(
        'opportunity','comment','user','organisation'
    ) NOT NULL,
    target_id BIGINT UNSIGNED NOT NULL,
    reason VARCHAR(150) NOT NULL,
    details TEXT,
    report_status ENUM(
        'pending','reviewing','resolved','dismissed'
    ) DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (reporter_user_id)
        REFERENCES users(user_id)
) ENGINE=InnoDB;

CREATE TABLE moderation_actions (
    action_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    moderator_user_id BIGINT UNSIGNED NOT NULL,
    target_type VARCHAR(100) NOT NULL,
    target_id BIGINT UNSIGNED NOT NULL,
    action_type VARCHAR(100) NOT NULL,
    reason TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (moderator_user_id)
        REFERENCES users(user_id)
) ENGINE=InnoDB;

CREATE TABLE content_flags (
    flag_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    target_type VARCHAR(100) NOT NULL,
    target_id BIGINT UNSIGNED NOT NULL,
    flag_reason VARCHAR(255) NOT NULL,
    flag_status ENUM('open','reviewed','cleared')
        DEFAULT 'open',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE admin_activity_logs (
    log_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    admin_user_id BIGINT UNSIGNED NOT NULL,
    action VARCHAR(255) NOT NULL,
    entity_type VARCHAR(100),
    entity_id BIGINT UNSIGNED NULL,
    ip_address VARCHAR(45),
    details JSON NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (admin_user_id)
        REFERENCES users(user_id)
) ENGINE=InnoDB;


-- ============================================================
-- 8. MONETISATION AND AUTOMATED PAYMENTS (8 TABLES)
-- ============================================================

CREATE TABLE plans (
    plan_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    plan_name VARCHAR(100) NOT NULL UNIQUE,
    plan_code VARCHAR(50) NOT NULL UNIQUE,
    description TEXT,
    price DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    currency CHAR(3) DEFAULT 'KES',
    billing_interval ENUM(
        'one_time','monthly','quarterly','annually'
    ) DEFAULT 'monthly',
    duration_days INT UNSIGNED NULL,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE plan_features (
    feature_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    plan_id INT UNSIGNED NOT NULL,
    feature_code VARCHAR(100) NOT NULL,
    feature_name VARCHAR(150) NOT NULL,
    feature_value JSON NULL,
    UNIQUE KEY unique_plan_feature (plan_id,feature_code),
    FOREIGN KEY (plan_id)
        REFERENCES plans(plan_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE subscriptions (
    subscription_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    organisation_id BIGINT UNSIGNED NULL,
    plan_id INT UNSIGNED NOT NULL,
    subscription_status ENUM(
        'pending','active','expired','cancelled','suspended'
    ) DEFAULT 'pending',
    starts_at DATETIME NULL,
    expires_at DATETIME NULL,
    auto_renew BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_subscription_status (
        subscription_status,expires_at
    ),
    FOREIGN KEY (user_id)
        REFERENCES users(user_id),
    FOREIGN KEY (organisation_id)
        REFERENCES organisations(organisation_id) ON DELETE SET NULL,
    FOREIGN KEY (plan_id)
        REFERENCES plans(plan_id)
) ENGINE=InnoDB;


-- CUSTOMER PAYMENTS AND M-PESA TRANSACTIONS

CREATE TABLE payments (
    payment_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,

    user_id BIGINT UNSIGNED NOT NULL,
    subscription_id BIGINT UNSIGNED NULL,

    amount DECIMAL(12,2) NOT NULL,
    currency CHAR(3) DEFAULT 'KES',

    payment_method ENUM(
        'mpesa','card','bank','other'
    ) DEFAULT 'mpesa',

    provider VARCHAR(50) DEFAULT 'daraja',

    -- STK PUSH IDENTIFIERS
    merchant_request_id VARCHAR(150),
    checkout_request_id VARCHAR(150),

    -- M-PESA TRANSACTION DETAILS
    transaction_reference VARCHAR(150) UNIQUE,
    mpesa_receipt_number VARCHAR(50) UNIQUE,
    phone_number VARCHAR(30),

    -- PAYMENT CONFIRMATION RESULTS
    result_code VARCHAR(20),
    result_description TEXT,

    payment_status ENUM(
        'initiated',
        'pending',
        'successful',
        'failed',
        'cancelled',
        'refunded'
    ) DEFAULT 'initiated',

    -- CALLBACK AND VERIFICATION TRACKING
    callback_received_at DATETIME NULL,
    verified_at DATETIME NULL,
    paid_at DATETIME NULL,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    INDEX idx_payment_user (user_id,created_at),
    INDEX idx_payment_status (payment_status),
    INDEX idx_payment_checkout (checkout_request_id),
    INDEX idx_payment_receipt (mpesa_receipt_number),

    FOREIGN KEY (user_id)
        REFERENCES users(user_id),

    FOREIGN KEY (subscription_id)
        REFERENCES subscriptions(subscription_id)
        ON DELETE SET NULL

) ENGINE=InnoDB;


-- M-PESA CALLBACK EVENTS

CREATE TABLE payment_webhook_events (
    webhook_event_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,

    payment_id BIGINT UNSIGNED NULL,

    provider VARCHAR(50) NOT NULL DEFAULT 'daraja',

    provider_event_id VARCHAR(190),

    event_type VARCHAR(100) NOT NULL,

    payload JSON NOT NULL,

    processing_status ENUM(
        'received',
        'processing',
        'processed',
        'failed',
        'duplicate'
    ) DEFAULT 'received',

    processing_attempts INT UNSIGNED DEFAULT 0,

    processing_error TEXT,

    received_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    processed_at DATETIME NULL,

    UNIQUE KEY unique_provider_event (
        provider,provider_event_id
    ),

    INDEX idx_webhook_status (processing_status),

    FOREIGN KEY (payment_id)
        REFERENCES payments(payment_id)
        ON DELETE SET NULL

) ENGINE=InnoDB;


-- PAYMENT VERIFICATION AUDIT LOG

CREATE TABLE payment_verification_logs (
    verification_log_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,

    payment_id BIGINT UNSIGNED NOT NULL,

    verification_source VARCHAR(100) NOT NULL,

    verification_status ENUM(
        'pending',
        'verified',
        'rejected',
        'error'
    ) NOT NULL,

    verification_reference VARCHAR(190),

    verification_message TEXT,

    verified_at DATETIME NULL,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    INDEX idx_verification_payment (payment_id),

    FOREIGN KEY (payment_id)
        REFERENCES payments(payment_id)
        ON DELETE CASCADE

) ENGINE=InnoDB;


-- INVOICES

CREATE TABLE invoices (
    invoice_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    payment_id BIGINT UNSIGNED NOT NULL UNIQUE,
    invoice_number VARCHAR(100) NOT NULL UNIQUE,
    amount DECIMAL(12,2) NOT NULL,
    currency CHAR(3) DEFAULT 'KES',
    invoice_status ENUM('issued','void','refunded')
        DEFAULT 'issued',
    issued_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id)
        REFERENCES users(user_id),
    FOREIGN KEY (payment_id)
        REFERENCES payments(payment_id)
) ENGINE=InnoDB;


-- PAID OPPORTUNITY PROMOTIONS

CREATE TABLE opportunity_promotions (
    promotion_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    opportunity_id BIGINT UNSIGNED NOT NULL,
    user_id BIGINT UNSIGNED NOT NULL,
    payment_id BIGINT UNSIGNED NULL,

    promotion_type ENUM(
        'featured','priority','highlighted','homepage'
    ) NOT NULL,

    promotion_status ENUM(
        'pending','active','expired','cancelled'
    ) DEFAULT 'pending',

    starts_at DATETIME NULL,
    expires_at DATETIME NULL,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    INDEX idx_promotion_status (
        promotion_status,expires_at
    ),

    FOREIGN KEY (opportunity_id)
        REFERENCES opportunities(opportunity_id),

    FOREIGN KEY (user_id)
        REFERENCES users(user_id),

    FOREIGN KEY (payment_id)
        REFERENCES payments(payment_id)
        ON DELETE SET NULL

) ENGINE=InnoDB;


-- ============================================================
-- 9. INITIAL SYSTEM ROLES
-- ============================================================

INSERT INTO roles (role_name,description) VALUES
('member','Registered platform member'),
('individual_publisher','Individual opportunity publisher'),
('organisation_publisher','Organisation opportunity publisher'),
('moderator','Content and community moderator'),
('super_admin','Platform administrator');


-- ============================================================
-- END OF OPPORTUNITY CONNECT DATABASE SCHEMA
-- ============================================================

