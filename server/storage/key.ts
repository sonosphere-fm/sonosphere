export const checked = (key: string) => {
  if (!/^[a-z0-9][a-z0-9/_-]*\.[a-z0-9]+$/.test(key) || key.includes("//")) throw new Error(`bad storage key: ${key}`);
  return key;
};
