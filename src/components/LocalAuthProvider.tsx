import { createContext, useContext, useEffect, useState } from "react";

type AuthContextType = {
  isLoaded: boolean;
  isSignedIn: boolean;
  user: {
    id: string;
    name: string;
    email: string;
    image?: string;
    role: "admin" | "user";
  } | null;
  signIn: (email: string, password: string) => Promise<{ email: string; role: "admin" | "user" } | null>;
  signOut: () => void;
};

const AuthContext = createContext<AuthContextType | null>(null);

export const LocalAuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [isLoaded, setIsLoaded] = useState(false);
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [user, setUser] = useState<AuthContextType["user"] | null>(null);

  // Initialize auth state from localStorage on mount
  useEffect(() => {
    const storedSession = localStorage.getItem("freebuff-session");
    if (storedSession) {
      const data = JSON.parse(storedSession);
      setUser(data);
      setIsSignedIn(!data.email || data.email === "admin@admin.com" ? true : false);
    }
    setIsLoaded(true);
  }, []);

  const signIn = async (email: string, password: string): Promise<{ email: string; role: "admin" | "user" } | null> => {
    // Demo credentials check
    if (email === "admin@admin.com" && password === "password") {
      setUser({
        id: "1",
        name: "Admin",
        email: "admin@admin.com",
        role: "admin",
      });
      localStorage.setItem("freebuff-session", JSON.stringify({
        id: "1",
        name: "Admin",
        email: "admin@admin.com",
        role: "admin",
      }));
      setIsSignedIn(true);
      return { email, role: "admin" } as const;
    }
    return null;
  };

  const signOut = () => {
    setUser(null);
    setIsSignedIn(false);
    localStorage.removeItem("freebuff-session");
  };

  if (!isLoaded) return <div>{/* Loading... */}</div>;

  return (
    <AuthContext.Provider value={{ isLoaded, isSignedIn, user, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useLocalAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useLocalAuth must be used within a LocalAuthProvider");
  }
  return context;
};