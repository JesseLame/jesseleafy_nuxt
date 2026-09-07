<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';

const route = useRoute();
const { user, isAuthenticated, isAdmin, isLoading, signOut } = useAuth();
const authError = ref('');
const authMenuOpen = ref(false);
const authMenuRef = ref<HTMLElement | null>(null);
const userDisplayLabel = computed(() => {
	const displayName = user.value?.user_metadata?.name;

	if (typeof displayName === 'string' && displayName.trim()) {
		return displayName.trim();
	}

	if (user.value?.email) {
		return user.value.email;
	}

	return 'Account';
});

const closeAuthMenu = () => {
	authMenuOpen.value = false;
};

const toggleAuthMenu = () => {
	authMenuOpen.value = !authMenuOpen.value;
};

const handleDocumentClick = (event: MouseEvent) => {
	if (!authMenuRef.value) {
		return;
	}

	if (event.target instanceof Node && !authMenuRef.value.contains(event.target)) {
		closeAuthMenu();
	}
};

const handleDocumentKeydown = (event: KeyboardEvent) => {
	if (event.key === 'Escape') {
		closeAuthMenu();
	}
};

const handleSignOut = async () => {
	authError.value = '';
	closeAuthMenu();

	try {
		await signOut();

		if (route.path !== '/') {
			await navigateTo('/');
		}
	} catch (error) {
		authError.value = error instanceof Error ? error.message : 'Unable to sign out right now.';
	}
};

onMounted(() => {
	document.addEventListener('click', handleDocumentClick);
	document.addEventListener('keydown', handleDocumentKeydown);
});

onBeforeUnmount(() => {
	document.removeEventListener('click', handleDocumentClick);
	document.removeEventListener('keydown', handleDocumentKeydown);
});
</script>

<template>
    <div class="sk-page flex min-h-screen flex-col">
        <!-- Header with Logo and Navigation -->
        <header class="sk-page-header">
            <div class="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-4 px-4 py-4 sm:flex-row">

                <!-- Clickable Logo -->
                <NuxtLink to="/" class="flex items-center">
                    <img src="/logo_2.png" alt="Jesse's Leafy Feasts logo" class="h-11 w-auto sk-logo" />
                </NuxtLink>

                <!-- Navigation Menu -->
                <nav class="sk-nav">
                    <NuxtLink to="/" class="sk-nav-link" :class="{ 'sk-nav-link-active': route.path === '/' }">
                        Home
                    </NuxtLink>
                    <NuxtLink to="/recipes" class="sk-nav-link"
                        :class="{ 'sk-nav-link-active': route.path === '/recipes' }">
                        Recipes
                    </NuxtLink>
                    <NuxtLink to="/list" class="sk-nav-link"
                        :class="{ 'sk-nav-link-active': route.path === '/list' }">
                        Grocery List
                    </NuxtLink>
                    <ClientOnly>
                        <NuxtLink v-if="isAuthenticated" to="/boards" class="sk-nav-link"
                            :class="{ 'sk-nav-link-active': route.path.startsWith('/boards') }">
                            Boards
                        </NuxtLink>
                        <NuxtLink v-if="isAuthenticated" to="/image-boards" class="sk-nav-link"
                            :class="{ 'sk-nav-link-active': route.path.startsWith('/image-boards') }">
                            Image Boards
                        </NuxtLink>
                    </ClientOnly>
                    <NuxtLink to="/about" class="sk-nav-link"
                        :class="{ 'sk-nav-link-active': route.path === '/about' }">
                        About
                    </NuxtLink>
                    <NuxtLink to="/contact" class="sk-nav-link"
                        :class="{ 'sk-nav-link-active': route.path === '/contact' }">
                        Contact
                    </NuxtLink>
                    <ClientOnly>
                        <template #fallback>
                            <button type="button" class="sk-btn sk-btn-sm sk-menu-toggle"
                                aria-label="Open account menu">
                                <span class="sr-only">Open account menu</span>
                                <span class="flex flex-col gap-1" aria-hidden="true">
                                    <span class="block h-0.5 w-4 rounded bg-current"></span>
                                    <span class="block h-0.5 w-4 rounded bg-current"></span>
                                    <span class="block h-0.5 w-4 rounded bg-current"></span>
                                </span>
                            </button>
                        </template>

                        <div v-if="!isLoading" ref="authMenuRef" class="relative">
                            <button v-if="!isAuthenticated" type="button" class="sk-btn sk-btn-sm sk-menu-toggle"
                                aria-label="Open account menu" :aria-expanded="authMenuOpen ? 'true' : 'false'"
                                @click.stop="toggleAuthMenu">
                                <span class="sr-only">Open account menu</span>
                                <span class="flex flex-col gap-1" aria-hidden="true">
                                    <span class="block h-0.5 w-4 rounded bg-current"></span>
                                    <span class="block h-0.5 w-4 rounded bg-current"></span>
                                    <span class="block h-0.5 w-4 rounded bg-current"></span>
                                </span>
                            </button>

                            <button v-else type="button" class="sk-btn sk-btn-sm" aria-label="Open account menu"
                                :aria-expanded="authMenuOpen ? 'true' : 'false'" @click.stop="toggleAuthMenu">
                                <span class="max-w-[12rem] truncate" :title="userDisplayLabel">
                                    {{ userDisplayLabel }}
                                </span>
                                <span class="text-xs" aria-hidden="true">
                                    ▼
                                </span>
                            </button>

                            <div v-if="authMenuOpen" class="sk-menu">
								<template v-if="!isAuthenticated">
									<NuxtLink to="/login" class="sk-menu-item" @click="closeAuthMenu">
                                        Login
                                    </NuxtLink>
                                    <NuxtLink to="/create-account" class="sk-menu-item" @click="closeAuthMenu">
                                        Create Account
                                    </NuxtLink>
								</template>

								<template v-else>
									<NuxtLink v-if="isAdmin" to="/admin/recipes" class="sk-menu-item"
										@click="closeAuthMenu">
										Admin
									</NuxtLink>
									<button type="button" class="sk-menu-item w-full text-left"
										@click="handleSignOut">
										Logout
									</button>
								</template>
							</div>
						</div>
					</ClientOnly>
                </nav>
            </div>
            <p v-if="authError" class="sk-hand mt-1 pb-3 text-center text-sm" style="color: var(--sk-berry)">
                {{ authError }}
            </p>
        </header>

        <!-- Main Content -->
        <main class="flex-1 px-4 py-6 sm:px-6">
            <slot />
        </main>

        <!-- Footer -->
        <footer class="sk-page-footer">
            <hr class="sk-divider mx-auto mb-4 max-w-xs" />
            <p class="sk-script">&copy; 2025 Jesse's Leafy Feasts &mdash; drawn &amp; cooked with love.</p>
        </footer>
    </div>
</template>

<style scoped>
.sk-page-header {
    position: relative;
    border-bottom: var(--sk-line) solid var(--sk-ink-faint);
    background-color: rgba(255, 255, 255, 0.88);
    backdrop-filter: blur(2px);
}

.sk-logo {
    transform: rotate(-0.8deg);
}

.sk-nav {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 0.35rem 1.1rem;
    font-family: var(--sk-hand);
    font-size: 0.94rem;
    font-weight: 600;
}

.sk-nav-link {
    position: relative;
    padding: 0.15rem 0.1rem;
    color: var(--sk-ink);
    transition: color var(--sk-transition), transform var(--sk-transition);
}

.sk-nav-link:hover {
    color: var(--sk-tomato);
}

.sk-nav-link::after {
    content: "";
    position: absolute;
    left: -0.1em;
    right: -0.1em;
    bottom: -0.3em;
    height: 8px;
    background-image: var(--sk-rule);
    background-repeat: no-repeat;
    background-size: 100% 8px;
    opacity: 0;
    transition: opacity var(--sk-transition);
    pointer-events: none;
}

.sk-nav-link:hover::after,
.sk-nav-link-active::after {
    opacity: 0.85;
}

.sk-nav-link-active {
    color: var(--sk-ink);
}

.sk-menu-toggle {
    padding: 0.4rem 0.6rem;
}

.sk-menu {
    position: absolute;
    right: 0;
    top: 100%;
    z-index: 20;
    margin-top: 0.6rem;
    min-width: 11rem;
    border: var(--sk-line) solid var(--sk-ink-faint);
    border-radius: var(--sk-radius-sm);
    background-color: var(--sk-paper);
    box-shadow: var(--sk-shadow);
    overflow: hidden;
}

.sk-menu-item {
    display: block;
    padding: 0.55rem 1rem;
    font-family: var(--sk-hand);
    font-size: 0.92rem;
    color: var(--sk-ink);
    text-align: left;
    transition: background-color var(--sk-transition);
}

.sk-menu-item:hover {
    background-color: var(--sk-paper-shade);
}

.sk-menu-item + .sk-menu-item {
    border-top: 1px solid var(--sk-ink-faint);
}

.sk-page-footer {
    padding: 1.5rem 1rem 2rem;
    text-align: center;
    font-size: 0.88rem;
    color: var(--sk-ink-soft);
}
</style>
