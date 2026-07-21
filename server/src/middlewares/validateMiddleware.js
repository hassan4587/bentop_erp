export const validate = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.body);

  if (!result.success) {
    const errors = result.error.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message,
    }));
    return res
      .status(400)
      .json({ error: "Validation failed", details: errors });
  }

  req.body = result.data; // replaced with parsed/cleaned data (e.g. trimmed strings)
  next();
};
