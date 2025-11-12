// src/contexts/WorkspaceContext.tsx
// Context para gerenciar workspace multi-tenant
import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { supabase } from '@/lib/supabase';

console.log('🔥🔥🔥 WorkspaceContext.tsx ARQUIVO CARREGADO 🔥🔥🔥');

interface Workspace {
  id: string;
  name: string;
  subdomain: string | null;
  owner_user_id: string;
  plan_type: 'free' | 'basic' | 'premium';
  status: 'active' | 'suspended' | 'cancelled';
  max_patients: number;
  custom_domain: string | null;
  logo_url: string | null;
  primary_color: string;
  onboarding_completed: boolean;
  created_at: string;
  updated_at: string;
}

interface WorkspaceMember {
  id: string;
  workspace_id: string;
  user_id: string;
  role: 'owner' | 'admin' | 'member';
  created_at: string;
}

interface WorkspaceContextType {
  workspace: Workspace | null;
  workspaceMember: WorkspaceMember | null;
  loading: boolean;
  error: string | null;
  switchWorkspace: (workspaceId: string) => Promise<void>;
  updateWorkspace: (updates: Partial<Workspace>) => Promise<void>;
  refetch: () => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextType | undefined>(undefined);

interface WorkspaceProviderProps {
  children: ReactNode;
}

export function WorkspaceProvider({ children }: WorkspaceProviderProps) {
  console.log('🔥🔥🔥 WorkspaceProvider RENDERIZADO 🔥🔥🔥');
  
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [workspaceMember, setWorkspaceMember] = useState<WorkspaceMember | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadUserWorkspace() {
    console.log('🔄 WorkspaceContext - loadUserWorkspace INICIADO');
    
    // Timeout de segurança - se demorar mais de 10s, abortar
    const timeoutId = setTimeout(() => {
      console.error('⏱️ WorkspaceContext - TIMEOUT! Abortando...');
      setLoading(false);
      setError('Timeout ao carregar workspace');
    }, 10000);
    
    try {
      setLoading(true);
      setError(null);

      // Verificar se usuário está autenticado
      console.log('🔍 WorkspaceContext - Chamando supabase.auth.getUser()...');
      
      const userPromise = supabase.auth.getUser();
      const userResult = await Promise.race([
        userPromise,
        new Promise((_, reject) => 
          setTimeout(() => reject(new Error('getUser timeout')), 5000)
        )
      ]);
      
      const { data: { user }, error: userError } = userResult as any;
      console.log('🔍 WorkspaceContext - getUser retornou:', { user: user?.id, userError });
      
      console.log('🔍 WorkspaceContext - Usuário:', user?.id, user?.email);
      
      if (!user) {
        console.log('❌ Usuário não autenticado');
        setWorkspace(null);
        setWorkspaceMember(null);
        setLoading(false);
        return;
      }

      // Buscar workspace do usuário
      console.log('🔍 WorkspaceContext - Buscando workspace_member...');
      
      const memberPromise = supabase
        .from('workspace_members')
        .select(`
          *,
          workspace:workspaces (*)
        `)
        .eq('user_id', user.id)
        .single();
      
      const memberResult = await Promise.race([
        memberPromise,
        new Promise((_, reject) => 
          setTimeout(() => reject(new Error('workspace_members query timeout')), 5000)
        )
      ]);
      
      const { data: memberData, error: memberError } = memberResult as any;

      console.log('🔍 WorkspaceContext - Resultado:', { memberData, memberError });

      if (memberError) {
        // Se não tem workspace, pode estar no primeiro login
        console.error('❌ WorkspaceContext - Erro ao buscar workspace:', memberError);
        console.error('   Code:', memberError.code);
        console.error('   Message:', memberError.message);
        console.error('   Details:', memberError.details);
        console.error('   Hint:', memberError.hint);
        setWorkspace(null);
        setWorkspaceMember(null);
        setLoading(false); // IMPORTANTE: Parar o loading mesmo com erro!
        return;
      }

      if (memberData) {
        // @ts-ignore - Supabase join types
        const memberDataAny = memberData as any;
        const workspaceData = Array.isArray(memberDataAny.workspace) 
          ? memberDataAny.workspace[0] 
          : memberDataAny.workspace;
        
        console.log('✅ Workspace carregado:', workspaceData);
        console.log('   ID:', workspaceData?.id);
        console.log('   Nome:', workspaceData?.name);
        console.log('   Status:', workspaceData?.status);
        
        if (workspaceData) {
          setWorkspace(workspaceData as Workspace);
          setWorkspaceMember({
            id: memberDataAny.id,
            workspace_id: memberDataAny.workspace_id,
            user_id: memberDataAny.user_id,
            role: memberDataAny.role,
            created_at: memberDataAny.created_at
          });
        }
      }
    } catch (err) {
      console.error('❌ WorkspaceContext - ERRO ao carregar workspace:', err);
      setError(err instanceof Error ? err.message : 'Erro ao carregar workspace');
    } finally {
      clearTimeout(timeoutId); // Limpar timeout
      console.log('🏁 WorkspaceContext - loadUserWorkspace FINALIZADO');
      console.log('   workspace:', workspace?.id);
      console.log('   loading:', false);
      setLoading(false);
    }
  }

  useEffect(() => {
    console.log('🚀 WorkspaceContext - useEffect MONTADO');
    loadUserWorkspace();

    // Escutar mudanças de autenticação
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event) => {
      console.log('🔔 WorkspaceContext - Auth event:', event);
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        await loadUserWorkspace();
      } else if (event === 'SIGNED_OUT') {
        setWorkspace(null);
        setWorkspaceMember(null);
      }
    });

    return () => {
      console.log('🔻 WorkspaceContext - useEffect DESMONTADO');
      subscription.unsubscribe();
    };
  }, []);

  async function switchWorkspace(workspaceId: string) {
    try {
      setLoading(true);
      setError(null);

      const { data, error } = await supabase
        .from('workspaces')
        .select('*')
        .eq('id', workspaceId)
        .single();

      if (error) throw error;
      
      setWorkspace(data as Workspace);
    } catch (err) {
      console.error('Erro ao trocar workspace:', err);
      setError(err instanceof Error ? err.message : 'Erro ao trocar workspace');
      throw err;
    } finally {
      setLoading(false);
    }
  }

  async function updateWorkspace(updates: Partial<Workspace>) {
    if (!workspace) throw new Error('Nenhum workspace ativo');

    try {
      const supabaseClient = supabase as any;
      const { data, error } = await supabaseClient
        .from('workspaces')
        .update(updates)
        .eq('id', workspace.id)
        .select()
        .single();

      if (error) throw error;
      
      setWorkspace(data as Workspace);
    } catch (err) {
      console.error('Erro ao atualizar workspace:', err);
      setError(err instanceof Error ? err.message : 'Erro ao atualizar workspace');
      throw err;
    }
  }

  return (
    <WorkspaceContext.Provider 
      value={{
        workspace,
        workspaceMember,
        loading,
        error,
        switchWorkspace,
        updateWorkspace,
        refetch: loadUserWorkspace
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  
  if (context === undefined) {
    throw new Error('useWorkspace deve ser usado dentro de WorkspaceProvider');
  }
  
  return context;
}

// Hook auxiliar para verificar se usuário é owner/admin
export function useIsWorkspaceAdmin() {
  const { workspaceMember } = useWorkspace();
  return workspaceMember?.role === 'owner' || workspaceMember?.role === 'admin';
}

// Hook auxiliar para verificar limites do plano
export function useWorkspaceLimits() {
  const { workspace } = useWorkspace();

  const limits = {
    free: {
      max_patients: 50,
      max_team_members: 1,
      features: ['basic_metrics', 'checkins']
    },
    basic: {
      max_patients: 200,
      max_team_members: 3,
      features: ['basic_metrics', 'checkins', 'advanced_metrics', 'custom_reports']
    },
    premium: {
      max_patients: 999999,
      max_team_members: 10,
      features: ['all']
    }
  };

  const currentLimit = workspace ? limits[workspace.plan_type] : limits.free;

  return {
    ...currentLimit,
    canAddPatient: (currentCount: number) => currentCount < currentLimit.max_patients,
    canAddTeamMember: (currentCount: number) => currentCount < currentLimit.max_team_members,
    hasFeature: (feature: string) => 
      currentLimit.features.includes('all') || currentLimit.features.includes(feature)
  };
}
