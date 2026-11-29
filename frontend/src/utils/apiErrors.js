/**
 * Normalizes an Axios error into { status, code, message, details }.
 * Prefers the `error.apiError` envelope attached by services/api.js.
 */
export function getApiError(error) {
  const apiError = error?.apiError;
  if (apiError) {
    return {
      status: apiError.status ?? error?.response?.status ?? null,
      code: apiError.code ?? null,
      message: apiError.message || "Something went wrong. Please try again.",
      details: apiError.details ?? null,
    };
  }
  const data = error?.response?.data;
  if (!error?.response) {
    return {
      status: null,
      code: "NETWORK_ERROR",
      message: "We couldn't reach the server. Check your connection and try again.",
      details: null,
    };
  }
  return {
    status: error.response.status ?? null,
    code: data?.code ?? null,
    message: data?.message || error?.message || "Something went wrong. Please try again.",
    details: data?.details ?? null,
  };
}

/**
 * Converts the `details` of a 422 VALIDATION_ERROR into a { fieldName: message } map.
 * Accepts an object map, an array of { field, message }, or an array of "field: message" strings.
 */
export function fieldErrorsFromDetails(details) {
  const result = {};
  if (!details) return result;

  const put = (field, message) => {
    if (typeof field === "string" && field && !result[field]) {
      result[field] = message || "Invalid value.";
    }
  };

  if (Array.isArray(details)) {
    details.forEach((item) => {
      if (typeof item === "string") {
        const index = item.indexOf(":");
        if (index > 0) put(item.slice(0, index).trim(), item.slice(index + 1).trim());
      } else if (item && typeof item === "object") {
        put(item.field || item.name || item.path, item.message || item.defaultMessage);
      }
    });
  } else if (typeof details === "object") {
    Object.entries(details).forEach(([key, value]) => {
      if (typeof value === "string") put(key, value);
      else if (Array.isArray(value)) put(key, value.join(", "));
      else put(key, value?.message);
    });
  }
  return result;
}
