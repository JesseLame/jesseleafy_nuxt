<script setup lang="ts">
import { computed, ref, watch } from 'vue';

useSeoMeta({
	title: "Login - Jesse's Leafy Feasts",
	description: 'Sign in to Jesse\'s Leafy Feasts with your email and password.',
});

const route = useRoute();

const email = ref('');
const password = ref('');
const errorMessage = ref('');
const isSubmitting = ref(false);

const { isAuthenticated, isLoading, signInWithPassword } = useAuth();

const normalizeRedirectTarget = (value: string | string[] | undefined) => {
	const candidate = Array.isArray(value) ? value[0] : value;

	if (!candidate || !candidate.startsWith('/')) {
		return '/';
	}

	return candidate;
};

const redirectTarget = computed(() => normalizeRedirectTarget(route.query.redirect as string | string[] | undefined));

const redirectIfAuthenticated = async () => {
	if (!isLoading.value && isAuthenticated.value) {
		await navigateTo(redirectTarget.value, { replace: true });
	}
};

watch(
	[isLoading, isAuthenticated, isSubmitting],
	async ([loading, authenticated, submitting]) => {
		if (!loading && authenticated && !submitting) {
			await redirectIfAuthenticated();
		}
	},
	{ immediate: true }
);

const handleSubmit = async () => {
	errorMessage.value = '';

	const trimmedEmail = email.value.trim();

	if (!trimmedEmail || !password.value) {
		errorMessage.value = 'Please enter both your email and password.';
		return;
	}

	isSubmitting.value = true;

	try {
		await signInWithPassword(trimmedEmail, password.value);
		await navigateTo(redirectTarget.value, { replace: true });
	} catch (error) {
		errorMessage.value = error instanceof Error ? error.message : 'Unable to sign in right now.';
	} finally {
		isSubmitting.value = false;
	}
};
</script>

<template>
	<div class="flex items-start justify-center px-1 py-6 sm:py-10">
		<div class="sk-panel w-full max-w-md sm:p-9">
			<h1 class="sk-display mb-3 text-4xl">
				Login
			</h1>
			<p class="sk-prose mb-6">
				Sign in with the email and password for your Jesse's Leafy Feasts account.
			</p>

			<form class="space-y-4" @submit.prevent="handleSubmit">
				<div>
					<label for="email" class="sk-label mb-1">Email</label>
					<input
						id="email"
						v-model="email"
						type="email"
						autocomplete="email"
						required
						class="sk-input"
						placeholder="you@example.com"
					/>
				</div>

				<div>
					<label for="password" class="sk-label mb-1">Password</label>
					<input
						id="password"
						v-model="password"
						type="password"
						autocomplete="current-password"
						required
						class="sk-input"
						placeholder="Enter your password"
					/>
				</div>

				<p v-if="isLoading && !isSubmitting" class="sk-hand text-sm" style="color: var(--sk-ink-soft)">
					Checking your session...
				</p>

				<p v-if="errorMessage" class="sk-hand text-sm" style="color: var(--sk-berry)">
					{{ errorMessage }}
				</p>

				<button
					type="submit"
					:disabled="isLoading || isSubmitting"
					class="sk-btn sk-btn-primary w-full"
				>
					{{ isSubmitting ? 'Signing in...' : 'Sign in' }}
				</button>
			</form>

			<p class="sk-prose mt-6 text-sm">
				Need an account?
				<NuxtLink to="/create-account" class="sk-link">
					Create one here
				</NuxtLink>
			</p>
		</div>
	</div>
</template>
