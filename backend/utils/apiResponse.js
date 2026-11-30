
function successResponse(
    res,
    message = 'Request completed successfully.',
    data = {},
    statusCode = 200
) {
    return res.status(statusCode).json({
        success: true,
        message,
        data
    });
}

function createdResponse(
    res,
    message = 'Record created successfully.',
    data = {}
) {
    return successResponse(res, message, data, 201);
}

function errorResponse(
    res,
    message = 'Request failed.',
    statusCode = 400,
    errors = null
) {
    return res.status(statusCode).json({
        success: false,
        message,
        ...(errors && { errors })
    });
}

function paginatedResponse(
    res,
    message,
    data,
    pagination
) {
    return res.status(200).json({
        success: true,
        message,
        data,
        pagination: {
            currentPage: pagination.currentPage,
            pageSize: pagination.pageSize,
            totalRecords: pagination.totalRecords,
            totalPages: Math.ceil(
                pagination.totalRecords / pagination.pageSize
            )
        }
    });
}

module.exports = {
    successResponse,
    createdResponse,
    errorResponse,
    paginatedResponse
};
