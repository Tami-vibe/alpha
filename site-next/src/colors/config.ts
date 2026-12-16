/** Batch A architecture only. Empty overrides preserve source colors. */
export interface ColorConfiguration {
 version: 1;
 semantic: Record<string,string>;
 themes: { light: Record<string,string>; dark: Record<string,string> };
 components: Record<string,Record<string,string>>;
 motion: Record<string,Record<string,string>>;
}
export const colorConfiguration:ColorConfiguration={version:1,semantic:{},themes:{light:{},dark:{}},components:{},motion:{}};
// Future authoring: validate color syntax/token allowlist, preview drafts, reset,
// export/import JSON, then commit approved config and build. No public writer.
