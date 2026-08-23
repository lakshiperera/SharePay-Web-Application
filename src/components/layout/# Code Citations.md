# Code Citations

## License: unknown
https://github.com/fmilabs/educational-plan/blob/c76f946624a4867e2cce12374e0ad26d94f9cf42/apps/educational-plan-frontend/src/app/hooks/is-mobile.ts

```
```jsx
// src/components/layout/DesktopLayout.jsx
import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  Home, Users, UserCheck, Activity, User, LogOut, Menu, X,
} from 'lucide-react';

export const DesktopLayout = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { logOut } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isMobile, setIsMobile] = React.useState(window.innerWidth < 768);

  React.useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const navItems = [
    { icon:
```


## License: unknown
https://github.com/endodog/timekeeping-management-client-side/blob/a8384cce097531c490d4a2c27f08f17df1a851c5/src/hooks/useResponsive.js

```
```jsx
// src/components/layout/DesktopLayout.jsx
import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  Home, Users, UserCheck, Activity, User, LogOut, Menu, X,
} from 'lucide-react';

export const DesktopLayout = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { logOut } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isMobile, setIsMobile] = React.useState(window.innerWidth < 768);

  React.useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const navItems = [
    { icon: Home, label: 'Home', path
```


## License: unknown
https://github.com/rivasbolinga/math-magicians/blob/41201ddfa5a2dc6dfd78228bafa231a70e7eb0fb/src/components/common/Navbar.js

```
```jsx
// src/components/layout/DesktopLayout.jsx
import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  Home, Users, UserCheck, Activity, User, LogOut, Menu, X,
} from 'lucide-react';

export const DesktopLayout = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { logOut } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isMobile, setIsMobile] = React.useState(window.innerWidth < 768);

  React.useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const navItems = [
    { icon: Home, label: 'Home', path
```


## License: unknown
https://github.com/fmilabs/educational-plan/blob/c76f946624a4867e2cce12374e0ad26d94f9cf42/apps/educational-plan-frontend/src/app/hooks/is-mobile.ts

```
```jsx
// src/components/layout/DesktopLayout.jsx
import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  Home, Users, UserCheck, Activity, User, LogOut, Menu, X,
} from 'lucide-react';

export const DesktopLayout = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { logOut } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isMobile, setIsMobile] = React.useState(window.innerWidth < 768);

  React.useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const navItems = [
    { icon:
```


## License: unknown
https://github.com/endodog/timekeeping-management-client-side/blob/a8384cce097531c490d4a2c27f08f17df1a851c5/src/hooks/useResponsive.js

```
```jsx
// src/components/layout/DesktopLayout.jsx
import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  Home, Users, UserCheck, Activity, User, LogOut, Menu, X,
} from 'lucide-react';

export const DesktopLayout = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { logOut } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isMobile, setIsMobile] = React.useState(window.innerWidth < 768);

  React.useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const navItems = [
    { icon: Home, label: 'Home', path
```


## License: unknown
https://github.com/rivasbolinga/math-magicians/blob/41201ddfa5a2dc6dfd78228bafa231a70e7eb0fb/src/components/common/Navbar.js

```
```jsx
// src/components/layout/DesktopLayout.jsx
import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  Home, Users, UserCheck, Activity, User, LogOut, Menu, X,
} from 'lucide-react';

export const DesktopLayout = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { logOut } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isMobile, setIsMobile] = React.useState(window.innerWidth < 768);

  React.useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const navItems = [
    { icon: Home, label: 'Home', path
```


## License: unknown
https://github.com/fmilabs/educational-plan/blob/c76f946624a4867e2cce12374e0ad26d94f9cf42/apps/educational-plan-frontend/src/app/hooks/is-mobile.ts

```
```jsx
// src/components/layout/DesktopLayout.jsx
import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  Home, Users, UserCheck, Activity, User, LogOut, Menu, X,
} from 'lucide-react';

export const DesktopLayout = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { logOut } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isMobile, setIsMobile] = React.useState(window.innerWidth < 768);

  React.useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const navItems = [
    { icon:
```


## License: unknown
https://github.com/endodog/timekeeping-management-client-side/blob/a8384cce097531c490d4a2c27f08f17df1a851c5/src/hooks/useResponsive.js

```
```jsx
// src/components/layout/DesktopLayout.jsx
import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  Home, Users, UserCheck, Activity, User, LogOut, Menu, X,
} from 'lucide-react';

export const DesktopLayout = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { logOut } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isMobile, setIsMobile] = React.useState(window.innerWidth < 768);

  React.useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const navItems = [
    { icon: Home, label: 'Home', path
```


## License: unknown
https://github.com/rivasbolinga/math-magicians/blob/41201ddfa5a2dc6dfd78228bafa231a70e7eb0fb/src/components/common/Navbar.js

```
```jsx
// src/components/layout/DesktopLayout.jsx
import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  Home, Users, UserCheck, Activity, User, LogOut, Menu, X,
} from 'lucide-react';

export const DesktopLayout = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { logOut } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isMobile, setIsMobile] = React.useState(window.innerWidth < 768);

  React.useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const navItems = [
    { icon: Home, label: 'Home', path
```


## License: unknown
https://github.com/fmilabs/educational-plan/blob/c76f946624a4867e2cce12374e0ad26d94f9cf42/apps/educational-plan-frontend/src/app/hooks/is-mobile.ts

```
```jsx
// src/components/layout/DesktopLayout.jsx
import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  Home, Users, UserCheck, Activity, User, LogOut, Menu, X,
} from 'lucide-react';

export const DesktopLayout = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { logOut } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isMobile, setIsMobile] = React.useState(window.innerWidth < 768);

  React.useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const navItems = [
    { icon:
```


## License: unknown
https://github.com/endodog/timekeeping-management-client-side/blob/a8384cce097531c490d4a2c27f08f17df1a851c5/src/hooks/useResponsive.js

```
```jsx
// src/components/layout/DesktopLayout.jsx
import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  Home, Users, UserCheck, Activity, User, LogOut, Menu, X,
} from 'lucide-react';

export const DesktopLayout = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { logOut } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isMobile, setIsMobile] = React.useState(window.innerWidth < 768);

  React.useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const navItems = [
    { icon: Home, label: 'Home', path
```


## License: unknown
https://github.com/rivasbolinga/math-magicians/blob/41201ddfa5a2dc6dfd78228bafa231a70e7eb0fb/src/components/common/Navbar.js

```
```jsx
// src/components/layout/DesktopLayout.jsx
import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  Home, Users, UserCheck, Activity, User, LogOut, Menu, X,
} from 'lucide-react';

export const DesktopLayout = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { logOut } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isMobile, setIsMobile] = React.useState(window.innerWidth < 768);

  React.useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const navItems = [
    { icon: Home, label: 'Home', path
```


## License: unknown
https://github.com/fmilabs/educational-plan/blob/c76f946624a4867e2cce12374e0ad26d94f9cf42/apps/educational-plan-frontend/src/app/hooks/is-mobile.ts

```
```jsx
// src/components/layout/DesktopLayout.jsx
import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  Home, Users, UserCheck, Activity, User, LogOut, Menu, X,
} from 'lucide-react';

export const DesktopLayout = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { logOut } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isMobile, setIsMobile] = React.useState(window.innerWidth < 768);

  React.useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const navItems = [
    { icon: Home, label: 'Home', path
```


## License: unknown
https://github.com/endodog/timekeeping-management-client-side/blob/a8384cce097531c490d4a2c27f08f17df1a851c5/src/hooks/useResponsive.js

```
```jsx
// src/components/layout/DesktopLayout.jsx
import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  Home, Users, UserCheck, Activity, User, LogOut, Menu, X,
} from 'lucide-react';

export const DesktopLayout = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { logOut } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isMobile, setIsMobile] = React.useState(window.innerWidth < 768);

  React.useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const navItems = [
    { icon: Home, label: 'Home', path
```


## License: unknown
https://github.com/rivasbolinga/math-magicians/blob/41201ddfa5a2dc6dfd78228bafa231a70e7eb0fb/src/components/common/Navbar.js

```
```jsx
// src/components/layout/DesktopLayout.jsx
import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  Home, Users, UserCheck, Activity, User, LogOut, Menu, X,
} from 'lucide-react';

export const DesktopLayout = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { logOut } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isMobile, setIsMobile] = React.useState(window.innerWidth < 768);

  React.useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const navItems = [
    { icon: Home, label: 'Home', path
```


## License: unknown
https://github.com/fmilabs/educational-plan/blob/c76f946624a4867e2cce12374e0ad26d94f9cf42/apps/educational-plan-frontend/src/app/hooks/is-mobile.ts

```
```jsx
// src/components/layout/DesktopLayout.jsx
import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  Home, Users, UserCheck, Activity, User, LogOut, Menu, X,
} from 'lucide-react';

export const DesktopLayout = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { logOut } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isMobile, setIsMobile] = React.useState(window.innerWidth < 768);

  React.useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const navItems = [
    { icon: Home, label: 'Home', path
```


## License: unknown
https://github.com/endodog/timekeeping-management-client-side/blob/a8384cce097531c490d4a2c27f08f17df1a851c5/src/hooks/useResponsive.js

```
```jsx
// src/components/layout/DesktopLayout.jsx
import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  Home, Users, UserCheck, Activity, User, LogOut, Menu, X,
} from 'lucide-react';

export const DesktopLayout = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { logOut } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isMobile, setIsMobile] = React.useState(window.innerWidth < 768);

  React.useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const navItems = [
    { icon: Home, label: 'Home', path
```


## License: unknown
https://github.com/rivasbolinga/math-magicians/blob/41201ddfa5a2dc6dfd78228bafa231a70e7eb0fb/src/components/common/Navbar.js

```
```jsx
// src/components/layout/DesktopLayout.jsx
import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  Home, Users, UserCheck, Activity, User, LogOut, Menu, X,
} from 'lucide-react';

export const DesktopLayout = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { logOut } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isMobile, setIsMobile] = React.useState(window.innerWidth < 768);

  React.useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const navItems = [
    { icon: Home, label: 'Home', path
```


## License: unknown
https://github.com/rivasbolinga/math-magicians/blob/41201ddfa5a2dc6dfd78228bafa231a70e7eb0fb/src/components/common/Navbar.js

```
```jsx
// src/components/layout/DesktopLayout.jsx
import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  Home, Users, UserCheck, Activity, User, LogOut, Menu, X,
} from 'lucide-react';

export const DesktopLayout = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { logOut } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isMobile, setIsMobile] = React.useState(window.innerWidth < 768);

  React.useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const navItems = [
    { icon: Home, label: 'Home', path
```


## License: unknown
https://github.com/fmilabs/educational-plan/blob/c76f946624a4867e2cce12374e0ad26d94f9cf42/apps/educational-plan-frontend/src/app/hooks/is-mobile.ts

```
```jsx
// src/components/layout/DesktopLayout.jsx
import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  Home, Users, UserCheck, Activity, User, LogOut, Menu, X,
} from 'lucide-react';

export const DesktopLayout = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { logOut } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isMobile, setIsMobile] = React.useState(window.innerWidth < 768);

  React.useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const navItems = [
    { icon: Home, label: 'Home', path
```


## License: unknown
https://github.com/endodog/timekeeping-management-client-side/blob/a8384cce097531c490d4a2c27f08f17df1a851c5/src/hooks/useResponsive.js

```
```jsx
// src/components/layout/DesktopLayout.jsx
import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  Home, Users, UserCheck, Activity, User, LogOut, Menu, X,
} from 'lucide-react';

export const DesktopLayout = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { logOut } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isMobile, setIsMobile] = React.useState(window.innerWidth < 768);

  React.useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const navItems = [
    { icon: Home, label: 'Home', path
```

