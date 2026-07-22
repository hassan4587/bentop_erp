import jwt from "jsonwebtoken";

export const authenticate = (req, res, next) => {
  const token = req.cookies.token;
  if (!token) {
    return res.status(401).json({ error: "No token provided" });
  }
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = payload; // makes { userId, email } available to any route after this
    next();
  } catch (error) {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
};
