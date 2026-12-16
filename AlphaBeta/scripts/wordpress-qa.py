"""Install the current local acceptance project's export into disposable WordPress."""
import http.client
import json
import os
from pathlib import Path
import secrets
import urllib.parse
from dev import access_file

os.umask(0o077)
root = Path(__file__).resolve().parents[1]
state = Path(os.getenv("ALPHABETA_STATE", root / ".local")).resolve()
native = "ALPHABETA_STATE" in os.environ
qa = state / os.getenv("WP_QA_DIR","wp-qa")
qa.mkdir(exist_ok=True)
modules = root/".local/wp-runner/node_modules"
node = str(modules/".bin/node")
site = qa/"site"
def serve(args):
    os.execv(node,[node, "--require", str(root/"scripts/wordpress-loopback.cjs"),
        str(modules/"@wp-playground/cli/wp-playground.js"), "server", "--port",os.getenv("WP_QA_PORT","9487"),
        "--wp",os.getenv("WP_QA_VERSION","7.1.5"), "--php-ini","upload_max_filesize","32M",
        "--php-ini","post_max_size","36M","--workers","2","--mount-dir",str(qa),"/qa",*args])
if (site/"wp-config.php").is_file() and os.getenv("WP_QA_DOWNLOAD_ONLY") != "1":
    if not any((site/"wp-content/database").rglob(".ht.sqlite")):
        raise SystemExit("Incomplete local site: preserve it for recovery.")
    serve(["--mount-dir-before-install",str(site),"/wordpress","--wordpress-install-mode","install-from-existing-files-if-needed"])

app = urllib.parse.urlsplit(json.loads((state/"config/gateway.json").read_text())["AppOrigin"])
if app.hostname != "app.alphabeta.localhost":
    raise SystemExit("This verification runner requires the local application.")
project = (state/os.getenv("QA_PROJECT_FILE","rossi-project" if native else "mission2-project")).read_text().strip()
account = access_file(state).read_text().split("Password: ")[1].strip()
def request(method, path, body=None, **headers):
    conn = http.client.HTTPConnection("127.0.0.1", app.port, timeout=15)
    conn.request(method, path, body, {"Host":app.netloc, **headers})
    return conn.getresponse()

login = request("POST", "/login", urllib.parse.urlencode({"user":"owner","password":account}),
                Origin=app.geturl(), **{"Content-Type":"application/x-www-form-urlencoded"})
if login.status != 303:
    raise SystemExit("Local verification sign-in failed.")
headers = {"Cookie":login.getheader("Set-Cookie").split(";")[0]}
for kind in (("html","wordpress","project") if native else ("html","wordpress")):
    query = "?" + urllib.parse.urlencode({"base":os.environ["STATIC_PUBLIC_BASE"]}) if kind=="html" and os.getenv("STATIC_PUBLIC_BASE") else ""
    if os.getenv("QA_SAVED_DRAFT") == "1" and kind in ("html", "wordpress"):
        query += ("&" if query else "?") + "source=saved-draft"
    response = request("GET", f"/api/projects/{project}/export/{kind}"+query, **headers)
    if response.status != 200:
        raise SystemExit(f"{kind} export returned {response.status}")
    data = response.read()
    if native:
        (qa/("project.json" if kind=="project" else kind+".zip")).write_bytes(data)
    else:
        (state/"smoke"/f"garage-aurora-{kind}.zip").write_bytes(data)
    if kind == "wordpress":
        (qa/"theme.zip").write_bytes(data)
if os.getenv("WP_QA_DOWNLOAD_ONLY") == "1":
    raise SystemExit(0)
password = secrets.token_urlsafe(24)
(qa/"login.txt").write_text(password)
php = """<?php
require_once '/wordpress/wp-load.php';
if (!wp_is_block_theme() || get_stylesheet() !== 'alphabeta-site') throw new Exception('Theme activation failed');
$pattern = WP_Block_Patterns_Registry::get_instance()->get_registered('alphabeta-site/page-1');
$id = wp_insert_post(['post_type'=>'page','post_status'=>'draft','post_title'=>'Native editor acceptance','post_content'=>wp_slash($pattern['content'])], true);
if (is_wp_error($id)) throw new Exception('Cannot seed editing fixture');
file_put_contents('/qa/result.json',wp_json_encode(['version'=>get_bloginfo('version'),'id'=>$id,'theme'=>get_stylesheet()]));
"""
if native:
    php = """<?php
require_once '/wordpress/wp-load.php';
wp_set_current_user(1);
if (!wp_is_block_theme() || !function_exists('ab_import_pages')) throw new Exception('Native theme activation failed');
$installed=ab_import_pages();
if(is_wp_error($installed)) throw new Exception($installed->get_error_message());
$front=get_option('page_on_front');
$page=get_page_by_path('services');
$children=get_pages(['parent'=>$page->ID,'sort_column'=>'menu_order']);
$estimate=get_page_by_path('estimate');
$subscriber=wp_create_user('qa-reader',wp_generate_password());
wp_set_current_user($subscriber);
$denied=ab_import_pages();
if(!is_wp_error($denied))throw new Exception('Subscriber could import.');
wp_set_current_user(1);
file_put_contents('/qa/result.json',wp_json_encode(['version'=>get_bloginfo('version'),'id'=>$front,'theme'=>get_stylesheet(),'service'=>$children[0]->ID,'directory'=>$page->ID,'estimate'=>$estimate->ID,'media'=>count(get_posts(['post_type'=>'attachment','posts_per_page'=>-1])),'subscriberDenied'=>true]));
"""
if os.getenv("QA_SAVED_DRAFT") == "1" and native:
    php = php.replace("$installed=ab_import_pages();", """add_filter('wp_insert_post_data',function($data) {
        if ($data['post_type']==='page' && $data['post_status']==='publish') $data['post_status']='draft';
        return $data;
    });
    update_user_meta(1,'show_admin_bar_front','false');
    $installed=ab_import_pages();""")
blueprint = {"steps":[{"step":"defineWpConfigConsts","consts":{"DISABLE_WP_CRON":True,"AUTOMATIC_UPDATER_DISABLED":True}},
                      {"step":"installTheme","themeData":{"resource":"vfs","path":"/qa/theme.zip"},"options":{"activate":True}},
                      {"step":"runPHP","code":php+"\nwp_set_password("+repr(password)+",1);"}]}
existing = os.getenv("WP_QA_EXISTING")
if existing:
    from zipfile import ZipFile
    with ZipFile(qa/"theme.zip") as package:
        slug = next(name.split("/")[0] for name in package.namelist() if name.endswith("/import-content.php"))
    host_theme=os.getenv("WP_QA_HOST_THEME","twentytwentyfour")
    if host_theme in ("astra","generatepress","kadence","oceanwp","neve"):
        import shutil
        shutil.copyfile(state.parent/(host_theme+".zip"),qa/"host.zip")
        blueprint["steps"].insert(-1,{"step":"installTheme","themeData":{"resource":"vfs","path":"/qa/host.zip"},"options":{"activate":False}})
    elif host_theme not in ("twentytwentyfour","twentytwentythree","twentytwentytwo"):
        raise SystemExit("Choose an installed core QA theme.")
    if existing not in ("core","functional","providers") or not slug.startswith("alphabeta-"):
        raise SystemExit("Unknown content import fixture.")
    blueprint["steps"][1]["options"]["activate"]=False
    portable = """<?php
    require_once '/wordpress/wp-load.php';
    wp_set_current_user(1);
    switch_theme(HOST_THEME);
    if (get_stylesheet()!==HOST_THEME) throw new Exception('Requested host theme unavailable');
    $slug=SLUG_VALUE;
    require_once wp_get_theme($slug)->get_stylesheet_directory().'/import-content.php';
    $posts=function(){global $wpdb;return (int)$wpdb->get_var("SELECT COUNT(*) FROM $wpdb->posts");};
    $settings=function(){return [get_stylesheet(),get_option('show_on_front'),get_option('page_on_front'),get_option('site_icon')];};
    $before=$posts();$original=$settings();
    $result=alphabeta_install_pages($slug,true);
    if ($original!==$settings()) throw new Exception('Import changed the host site configuration');
    if (FUNCTIONAL_VALUE) {
        if (!is_wp_error($result) || strpos($result->get_error_message(),'alphabeta/request')===false || $posts()!==$before) throw new Exception('Expected an atomic preflight rejection');
        $detail=['missing'=>$result->get_error_message(),'created'=>0];
    }else{
        if (is_wp_error($result)) throw new Exception($result->get_error_message());
        $home=get_posts(['post_type'=>'page','post_status'=>'draft','meta_key'=>'_ab_seed','meta_value'=>$slug.':content:home','numberposts'=>1]);
        if (!$home || strpos($home[0]->post_content,'wp:heading')===false) throw new Exception('Imported draft unavailable');
        $after=$posts();
        $again=alphabeta_install_pages($slug,true);
        if(is_wp_error($again)||$posts()!==$after) throw new Exception('Import retry duplicated posts or media');
        $detail=['id'=>$home[0]->ID,'created'=>$after-$before,'retry'=>true];
    }
    file_put_contents('/qa/result.json',wp_json_encode($detail+['theme'=>get_stylesheet(),'version'=>get_bloginfo('version'),'settingsPreserved'=>true]));
    """
    portable=portable.replace("HOST_THEME",repr(host_theme)).replace("SLUG_VALUE",repr(slug)).replace("FUNCTIONAL_VALUE","true" if existing=="functional" else "false")
    if os.getenv("WP_QA_EDITOR_HOST")=="child":
        # Exercise the standard editor hook from a site-owned child theme, without writing its parent.
        child="ab-qa-"+host_theme
        child_code="""$parent=HOST_THEME;
        $child=CHILD_THEME;$base=get_theme_root().'/'.$child;
        wp_mkdir_p($base);
        file_put_contents($base.'/style.css',"/*\nTheme Name: Local QA child\nTemplate: ".$parent."\n*/");
        file_put_contents($base.'/functions.php', '<?php $ab_hook=get_theme_root()."/'.SLUG_VALUE.'/editor-preview.php"; if(is_readable($ab_hook))require_once $ab_hook;');
        wp_clean_themes_cache();switch_theme($child);"""
        child_code=child_code.replace("HOST_THEME",repr(host_theme)).replace("CHILD_THEME",repr(child)).replace("SLUG_VALUE",repr(slug))
        portable=portable.replace("switch_theme("+repr(host_theme)+");",child_code).replace("get_stylesheet()!=="+repr(host_theme),"get_stylesheet()!=="+repr(child))
        portable=portable.replace("$before=$posts();","update_option('ab_editor_'.$slug.'_'.get_stylesheet(),true,false);$before=$posts();")
        portable=portable.replace("'theme'=>get_stylesheet()","'theme'=>get_template(),'stylesheet'=>get_stylesheet()")
    if existing=="providers":
        import shutil
        from zipfile import ZipFile
        packages=["wpforms-lite.2.0.5.2.zip","complianz-gdpr.7.5.9.zip"]
        for package in packages:
            shutil.copyfile(state.parent/package,qa/package)
        blueprint["steps"][0]["consts"]["WP_HTTP_BLOCK_EXTERNAL"]=True
        setup="""$fields=[
            '0'=>['id'=>'0','type'=>'text','label'=>'Veicolo','required'=>'1'],
            '1'=>['id'=>'1','type'=>'textarea','label'=>'Descrizione','required'=>'1']
        ];
        $form=wpforms()->form->add('QA workshop request',['post_content'=>wpforms_encode(['fields'=>$fields,'field_id'=>2,
            'settings'=>['notification_enable'=>'0','submit_text'=>'Invia richiesta','confirmations'=>['1'=>['id'=>'1','type'=>'message','message'=>'Richiesta ricevuta in QA.']]]])]);
        if (!$form) throw new Exception('Could not configure local WPForms fixture');
        $definition=json_decode(get_post_field('post_content',$form,'raw'),true);
        $definition['id']=(int)$form;
        if (!wpforms()->form->update($form,$definition)) throw new Exception('Could not save fixture form');
        $saved=json_decode(get_post_field('post_content',$form,'raw'),true);
        if ((int)$saved['id']!==(int)$form || $saved['settings']['notification_enable']!=='0') throw new Exception('Unexpected saved form configuration');
        update_option('cmplz_options',array_merge(get_option('cmplz_options',[]),['regions'=>['eu'],'enable_cookie_banner'=>'yes','uses_thirdparty_services'=>'yes','uses_ad_cookies'=>'yes','compile_statistics'=>'no']));
        update_option('cmplz_wizard_completed_once',true);
        """
        portable=portable.replace("$before=$posts();",setup+"$before=$posts();").replace("alphabeta_install_pages($slug,true)","alphabeta_install_pages($slug,true,$form,true)")
        portable=portable.replace("'created'=>$after-$before","'form'=>$form,'created'=>$after-$before")
        blueprint["steps"][2:2]=[{"step":"installPlugin","pluginData":{"resource":"vfs","path":"/qa/"+p},"options":{"activate":True}} for p in packages]
    if os.getenv("WP_QA_IMPORT_UI")=="1":
        if existing!="providers" or os.getenv("WP_QA_EDITOR_HOST")!="child": raise SystemExit("The import screen fixture needs a site-owned editor bootstrap and providers.")
        portable=portable.split("$before=$posts();")[0]+"""file_put_contents('/qa/result.json',wp_json_encode(['theme'=>get_template(),'package'=>$slug,'form'=>$form,'stylesheet'=>get_stylesheet()]));"""
    blueprint["steps"][-1]["code"]=portable+"\nwp_set_password("+repr(password)+",1);"
    if os.getenv("WP_QA_CLI_PREVIEW")=="1":
        import shutil
        shutil.copyfile(state.parent/"wp-cli.phar",qa/"wp-cli.phar")
        steps=blueprint["steps"]
        steps.insert(-1,{"step":"wp-cli","wpCliPath":"/qa/wp-cli.phar","command":["wp","--user=admin","eval-file","wp-content/themes/"+slug+"/import-content.php",slug,"0","preview"]})
        preview_check="""$preview_drafts=get_posts(['post_type'=>'page','post_status'=>'draft','meta_key'=>'_ab_seed','fields'=>'ids']);if ($preview_drafts) throw new Exception('Preview created drafts');"""
        steps[-1]["code"]=steps[-1]["code"].replace("wp_set_current_user(1);","wp_set_current_user(1);"+preview_check,1)
        if os.getenv("WP_QA_CLI_CHOICES")=="1":
            # The official Blueprint step has no stdin. Feed the real WP-CLI PHAR a
            # terminal transcript in the same disposable installation.
            for scenario,answers in [("cancel","no\nn\n"),("opt-out","no\ny\n"),("default","\ny\n")]:
                cli="""<?php
                putenv('SHELL_PIPE=0');
                $fixture=json_decode(file_get_contents('/qa/result.json'),true);
                $GLOBALS['argv']=['/qa/wp-cli.phar','--path=/wordpress','--require=/tmp/playground-wp-cli-overrides.php','--user=admin','eval-file','wp-content/themes/'.SLUG.'/import-content.php',SLUG,(string)$fixture['form'],'kit-style'];
                $stream=fopen('php://memory','w+');fwrite($stream,INPUT);rewind($stream);
                define('STDIN',$stream);define('STDOUT',fopen('/qa/cli-OUT.txt','w'));define('STDERR',fopen('php://stderr','w'));
                require '/qa/wp-cli.phar';"""
                cli=cli.replace("SLUG",repr(slug)).replace("INPUT",json.dumps(answers)).replace("OUT.txt",scenario+".txt")
                steps.append({"step":"runPHP","code":cli})
                expected="false" if scenario=="opt-out" else "true"
                check="""<?php require_once '/wordpress/wp-load.php';
                $text=file_get_contents('/qa/cli-OUT.txt');
                if (strpos($text,"On your live site, this page will use YOUR site's header and footer.")===false || strpos($text,"Load your theme's styles into the Gutenberg editor")===false) throw new Exception('Missing import preview or opt-in.');
                if ((bool)get_option('ab_editor_'.SLUG.'_'.get_stylesheet())!==EXPECTED) throw new Exception('Incorrect saved editor opt-in.');
                """
                steps.append({"step":"runPHP","code":check.replace("OUT.txt",scenario+".txt").replace("SLUG",repr(slug)).replace("EXPECTED",expected)})
(qa/"blueprint.json").write_text(json.dumps(blueprint))
if os.getenv("WP_QA_CORE"):
    import shutil
    shutil.copytree(Path(os.environ["WP_QA_CORE"]).resolve(),site)
    mode = "install-from-existing-files"
else:
    site.mkdir(exist_ok=True)
    mode = "download-and-install"
serve(["--mount-dir-before-install",str(site),"/wordpress","--wordpress-install-mode",mode,"--blueprint",str(qa/"blueprint.json")])
