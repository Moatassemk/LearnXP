import { api } from './api.js';

const query = (params) => {
  const search = new URLSearchParams(Object.entries(params).filter(([, value]) => value != null && value !== ''));
  const text = search.toString();
  return text ? `?${text}` : '';
};

export const listPosts = (params = {}) => api(`/community${query(params)}`);
export const createPost = async (post) => (await api('/community', { method: 'POST', body: post })).post;
export const deletePost = (id) => api(`/community/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const likePost = async (id) => (await api(`/community/${encodeURIComponent(id)}/like`, { method: 'PUT', body: {} })).post;
export const listComments = async (id) => (await api(`/community/${encodeURIComponent(id)}/comments`)).comments;
export const createComment = async (id, body) => (await api(`/community/${encodeURIComponent(id)}/comments`, { method: 'POST', body: { body } })).comment;
export const deleteComment = (postId, commentId) => api(`/community/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}`, { method: 'DELETE' });
