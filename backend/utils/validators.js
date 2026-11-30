
const { z } = require('zod');

// =====================================
// EMAIL VALIDATION
// =====================================

const emailSchema = z
    .string()
    .trim()
    .email('Please provide a valid email address.')
    .max(254)
    .transform(value => value.toLowerCase());


// =====================================
// PASSWORD VALIDATION
// =====================================

const passwordSchema = z
    .string()
    .min(12, 'Password must contain at least 12 characters.')
    .max(128, 'Password cannot exceed 128 characters.')
    .regex(/[a-z]/, 'Password must contain a lowercase letter.')
    .regex(/[A-Z]/, 'Password must contain an uppercase letter.')
    .regex(/[0-9]/, 'Password must contain a number.')
    .regex(
        /[^A-Za-z0-9]/,
        'Password must contain a special character.'
    );


// =====================================
// NAME VALIDATION
// =====================================

const nameSchema = z
    .string()
    .trim()
    .min(2, 'Name must contain at least 2 characters.')
    .max(150, 'Name cannot exceed 150 characters.');


// =====================================
// REGISTRATION VALIDATION
// =====================================

const registrationSchema = z.object({
    fullName: nameSchema,

    email: emailSchema,

    password: passwordSchema,

    confirmPassword: z.string().min(1, 'Please confirm your password.')
}).strict().refine(
    data => data.password === data.confirmPassword,
    {
        message: 'Passwords do not match.',
        path: ['confirmPassword']
    }
);


// =====================================
// LOGIN VALIDATION
// =====================================

const loginSchema = z.object({
    email: emailSchema,

    password: z
        .string()
        .min(1, 'Password is required.')
        .max(128)
}).strict();


// =====================================
// PAGINATION VALIDATION
// =====================================

const paginationSchema = z.object({
    page: z.coerce
        .number()
        .int()
        .min(1)
        .default(1),

    limit: z.coerce
        .number()
        .int()
        .min(1)
        .max(100)
        .default(20)
});


// =====================================
// DATABASE ID VALIDATION
// =====================================

const idSchema = z.coerce
    .number()
    .int()
    .positive('Invalid record ID.');


// =====================================
// VALIDATION HELPER
// =====================================

function validate(schema, data) {
    return schema.safeParse(data);
}


module.exports = {
    emailSchema,
    passwordSchema,
    nameSchema,
    registrationSchema,
    loginSchema,
    paginationSchema,
    idSchema,
    validate
};
