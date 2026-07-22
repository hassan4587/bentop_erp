import axios from "axios";

const api = axios.create({
  baseURL: "http://localhost:5000/api",
  withCredentials: true, // required to send/receive httpOnly cookies cross-origin
});

export default api;
