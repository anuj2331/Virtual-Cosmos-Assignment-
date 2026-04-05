import axios from "axios";

// ✅ Create axios instance
const API = axios.create({
  baseURL: "http://localhost:5000",
  timeout: 5000,
});

// ================= USER APIs =================

// Create user
export const createUser = async (data) => {
  try {
    const res = await API.post("/user", data);
    return res.data;
  } catch (error) {
    console.error("createUser error:", error.response?.data || error.message);
    throw error;
  }
};

// Update user position
export const updateUser = async (id, data) => {
  try {
    const res = await API.put(`/user/${id}`, data);
    return res.data;
  } catch (error) {
    console.error("updateUser error:", error.response?.data || error.message);
  }
};

// ================= MESSAGE APIs =================

// Send message (optional if using socket)
export const sendMessage = async (data) => {
  try {
    const res = await API.post("/message", data);
    return res.data;
  } catch (error) {
    console.error("sendMessage error:", error.response?.data || error.message);
  }
};

// Get messages between users
export const getMessages = async (user1, user2) => {
  try {
    const res = await API.get(`/messages/${user1}/${user2}`);
    return res.data;
  } catch (error) {
    console.error("getMessages error:", error.response?.data || error.message);
  }
};

export default API;