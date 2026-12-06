export const title = "A counter";

export const state = (v) => (v.count <= 2 ? "Low" : "High");

export const step = (action, from, to) =>
  action === "Increment" ? "you count up" : action === "Reset" ? "you start over" : undefined;

export const group = (v) => (v.count === 0 ? "fresh" : "busy");

export const colors = { fresh: "teal", busy: "orange" };
