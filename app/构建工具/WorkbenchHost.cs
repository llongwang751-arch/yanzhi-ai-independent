using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

internal static class Native {
    [DllImport("user32.dll")] internal static extern bool SetProcessDpiAwarenessContext(IntPtr context);
    [DllImport("user32.dll")] internal static extern uint GetDpiForWindow(IntPtr hwnd);
    [DllImport("user32.dll")] internal static extern bool ReleaseCapture();
    [DllImport("user32.dll")] internal static extern IntPtr SendMessage(IntPtr hwnd,int msg,IntPtr wparam,IntPtr lparam);
}
internal sealed class CaptionButton : Button {
    private readonly int kind;
    private bool hover;
    internal Color Ink = Color.FromArgb(25,29,39);
    internal CaptionButton(int action,string label){
        kind=action;Text=label;AccessibleName=label;AccessibleRole=AccessibleRole.PushButton;TabStop=false;FlatStyle=FlatStyle.Flat;FlatAppearance.BorderSize=0;
        SetStyle(ControlStyles.UserPaint|ControlStyles.AllPaintingInWmPaint|ControlStyles.OptimizedDoubleBuffer,true);
    }
    protected override void OnMouseEnter(EventArgs e){base.OnMouseEnter(e);hover=true;Invalidate();}
    protected override void OnMouseLeave(EventArgs e){base.OnMouseLeave(e);hover=false;Invalidate();}
    protected override void OnPaint(PaintEventArgs e){
        Color bg=hover?(kind==2?Color.FromArgb(196,43,28):ControlPaint.Dark(BackColor,0.08f)):BackColor;
        e.Graphics.Clear(bg);
        float f=Height/34f;
        if(kind==0){
            int w=(int)Math.Round(10*f),h=Math.Max(1,(int)Math.Round(f));
            using(Brush b=new SolidBrush(Ink))e.Graphics.FillRectangle(b,(Width-w)/2,(Height-h)/2,w,h);
            return;
        }
        e.Graphics.TranslateTransform((int)(Width/2f),(int)(Height/2f));e.Graphics.ScaleTransform(f,f);
        e.Graphics.SmoothingMode=SmoothingMode.AntiAlias;
        using(Pen pen=new Pen(hover&&kind==2?Color.White:Ink,1f)){
            if(kind==2){e.Graphics.DrawLine(pen,-4.7f,-4.7f,4.7f,4.7f);e.Graphics.DrawLine(pen,4.7f,-4.7f,-4.7f,4.7f);}
            else if(FindForm().WindowState==FormWindowState.Maximized){
                e.Graphics.DrawRectangle(pen,-2.2f,-4.5f,6.8f,6.8f);using(Brush b=new SolidBrush(bg))e.Graphics.FillRectangle(b,-4.5f,-2.5f,6.9f,7.2f);e.Graphics.DrawRectangle(pen,-4.5f,-2.5f,6.9f,7.2f);
            }else e.Graphics.DrawRectangle(pen,-4.6f,-4.6f,9.2f,9.2f);
        }
    }
}
internal sealed class Workbench : Form {
    readonly Uri address;
    readonly string signal;
    readonly bool pet;
    readonly int initialWidth,initialHeight;
    readonly WebView2 web=new WebView2();
    readonly Panel caption=new Panel();
    readonly CaptionButton[] buttons={new CaptionButton(0,"最小化"),new CaptionButton(1,"最大化"),new CaptionButton(2,"关闭")};
    Image portrait;
    Color ink=Color.FromArgb(60,63,71),edge=Color.FromArgb(223,226,230);
    bool ready,laidOut;
    Rectangle previousBounds;
    internal Workbench(Uri uri,string evt,int width,int height){
        address=uri;signal=evt;initialWidth=width;initialHeight=height;
        pet=uri.Query.IndexOf("petPanel=",StringComparison.OrdinalIgnoreCase)>=0;
        Text=pet?"盐值AI · 桌宠":"盐值AI独立版";AccessibleName=Text;
        AutoScaleMode=AutoScaleMode.None;FormBorderStyle=FormBorderStyle.None;StartPosition=FormStartPosition.Manual;
        BackColor=Color.FromArgb(236,238,243);ShowInTaskbar=true;
        try{Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);}catch{}
        try{portrait=new Bitmap(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"..","..","assets","ui","avatar.png"));}catch{}
        Controls.Add(web);if(!pet){
            caption.BackColor=Color.FromArgb(243,245,248);Controls.Add(caption);
            caption.Paint+=DrawCaption;caption.MouseDown+=delegate(object o, MouseEventArgs e){if(e.Button==MouseButtons.Left){if(e.Clicks==2)ToggleMax();else Drag();}};
            foreach(CaptionButton b in buttons){b.BackColor=BackColor;caption.Controls.Add(b);}
            buttons[0].Click+=delegate{WindowState=FormWindowState.Minimized;};buttons[1].Click+=delegate{ToggleMax();};
            buttons[2].Click+=delegate{Close();};
        }
        Shown+=delegate{LayoutWindow();StartBrowser();};
    }
    int Pixel(int v){uint dpi=96;try{dpi=Native.GetDpiForWindow(Handle);}catch{}return Math.Max(1,(int)Math.Round(v*dpi/96.0));}
    void LayoutWindow(){
        if(!laidOut){
            Rectangle work=Screen.FromPoint(Cursor.Position).WorkingArea;int width=Math.Min(Pixel(initialWidth),work.Width),height=Math.Min(Pixel(initialHeight),work.Height);
            laidOut=true;SetBounds(work.Left+(work.Width-width)/2, work.Top+(work.Height-height)/2,width,height);
            MinimumSize=pet?new Size(Pixel(280),Pixel(330)):new Size(Math.Min(Pixel(540),work.Width),Math.Min(Pixel(380),work.Height));
        }
        int top=pet?0:Pixel(34);caption.SetBounds(0,0,ClientSize.Width,top);
        int inset=Pixel(1),buttonWidth=(Pixel(138)-inset)/3;
        for(int i=0;i<buttons.Length;i++){buttons[i].SetBounds(ClientSize.Width-inset-(3-i)*buttonWidth,inset,buttonWidth,Math.Max(1,top-inset));buttons[i].Invalidate();}
        buttons[1].Text=buttons[1].AccessibleName=WindowState==FormWindowState.Maximized?"还原":"最大化";
        web.SetBounds(0,top,ClientSize.Width,Math.Max(1,ClientSize.Height-top));
    }
    protected override void OnSizeChanged(EventArgs e){base.OnSizeChanged(e);if(laidOut)LayoutWindow();}
    void DrawCaption(object o,PaintEventArgs e){
        float f=caption.Height/34f;e.Graphics.ScaleTransform(f,f);
        if(portrait!=null){e.Graphics.InterpolationMode=InterpolationMode.HighQualityBicubic;e.Graphics.DrawImage(portrait,13,7,19,19);}
        e.Graphics.TextRenderingHint=System.Drawing.Text.TextRenderingHint.AntiAliasGridFit;
        using(var font=new Font("Microsoft YaHei UI",12.5f,FontStyle.Bold,GraphicsUnit.Pixel))
        using(var brush=new SolidBrush(ink))using(var sf=new StringFormat{LineAlignment=StringAlignment.Center}){
            e.Graphics.DrawString("盐值AI",font,brush,new RectangleF(39,1,170,34),sf);}
        using(var pen=new Pen(edge,1/f))e.Graphics.DrawLine(pen,0,34-.5f/f,caption.Width/f,34-.5f/f);
        if(caption.BackColor.ToArgb()==Color.FromArgb(243,245,248).ToArgb()){
            e.Graphics.ResetTransform();
            using(var b=new SolidBrush(Color.FromArgb(243,243,243))){
                int w=Pixel(1);e.Graphics.FillRectangle(b,0,0,w,caption.Height);e.Graphics.FillRectangle(b,caption.Width-w,0,w,caption.Height);
            }
        }
    }
    void Drag(){Native.ReleaseCapture();Native.SendMessage(Handle,0xA1,(IntPtr)2,IntPtr.Zero);}
    void ToggleMax(){
        if(pet)return;
        if(WindowState==FormWindowState.Maximized){
            WindowState=FormWindowState.Normal;
            if(!previousBounds.IsEmpty)Bounds=previousBounds;
        }else{
            previousBounds=Bounds;
            MaximizedBounds=Screen.FromControl(this).WorkingArea;
            WindowState=FormWindowState.Maximized;
        }
        LayoutWindow();
    }
    protected override CreateParams CreateParams{get{var cp=base.CreateParams;if(!pet)cp.Style|=0x00040000|0x00010000|0x00020000|0x00080000;return cp;}}
    protected override void WndProc(ref Message m){
        if(m.Msg==0x83 && !pet){m.Result=IntPtr.Zero;return;}
        if(m.Msg==0x84 && !pet&&WindowState==FormWindowState.Normal){
            var p=PointToClient(new Point(unchecked((short)(long)m.LParam),unchecked((short)((long)m.LParam>>16))));int k=Pixel(5);
            bool l=p.X<k,r=p.X>=ClientSize.Width-k,t=p.Y<k,b=p.Y>=ClientSize.Height-k;
            int hit=t?(l?13:r?14:12):b?(l?16:r?17:15):l?10:r?11:0;
            if(hit!=0){m.Result=(IntPtr)hit;return;}
        }
        base.WndProc(ref m);if(m.Msg==0x02E0 && laidOut)LayoutWindow();
    }
    bool SameOrigin(string value){
        Uri uri;return Uri.TryCreate(value,UriKind.Absolute,out uri)&&uri.Scheme==address.Scheme&&uri.Host==address.Host&&uri.Port==address.Port;
    }
    void External(string value){
        Uri uri;if(Uri.TryCreate(value,UriKind.Absolute,out uri)&&(uri.Scheme=="https"||uri.Scheme=="http")){
            try{Process.Start(new ProcessStartInfo(uri.AbsoluteUri){UseShellExecute=true});}catch{}
        }
    }
    static bool TryColor(string value,out Color c){
        c=Color.Empty;if(value==null||!System.Text.RegularExpressions.Regex.IsMatch(value,@"^#[a-fA-F0-9]{6}$"))return false;
        c=ColorTranslator.FromHtml(value);return true;
    }
    async void StartBrowser(){
        try{
            var profile=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"SaltStudioIndependent","WebView2");
            var env=await CoreWebView2Environment.CreateAsync(null,profile);await web.EnsureCoreWebView2Async(env);
            var core=web.CoreWebView2;
            core.Settings.IsStatusBarEnabled=false;core.Settings.IsZoomControlEnabled=false;
            core.NavigationStarting+=delegate(object s,CoreWebView2NavigationStartingEventArgs e){if(!SameOrigin(e.Uri)){e.Cancel=true;if(e.IsUserInitiated)External(e.Uri);}};
            core.NewWindowRequested+=delegate(object s,CoreWebView2NewWindowRequestedEventArgs e){e.Handled=true;if(e.IsUserInitiated){if(SameOrigin(e.Uri))core.Navigate(e.Uri);else External(e.Uri);}};
            core.WindowCloseRequested+=delegate{Close();};
            core.DownloadStarting+=delegate(object s,CoreWebView2DownloadStartingEventArgs e){
                var deferral=e.GetDeferral();
                BeginInvoke((Action)delegate{
                    try {
                        using(var f=new SaveFileDialog{FileName=Path.GetFileName(e.ResultFilePath),OverwritePrompt=true,AddExtension=false,RestoreDirectory=true}){
                            if(f.ShowDialog(this)==DialogResult.OK)e.ResultFilePath=f.FileName;
                            else e.Cancel=true;
                            e.Handled=true;
                        }
                    } catch { e.Cancel=true; } finally { deferral.Complete(); }
                });
            };
            core.WebMessageReceived+=async delegate(object s,CoreWebView2WebMessageReceivedEventArgs e){
                if(!SameOrigin(e.Source))return;
                string value;try{value=e.TryGetWebMessageAsString();}catch{return;}
                if(!pet && value=="capture-material-preview"){
                    try{
                        using(var png=new MemoryStream()){
                            await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,png);
                            if(SameOrigin(core.Source))core.PostWebMessageAsString("material-png:"+Convert.ToBase64String(png.ToArray()));
                        }
                    }catch{if(SameOrigin(core.Source))core.PostWebMessageAsString("material-png:error");}
                    return;
                }
                if(pet&&value=="drag"){Drag();return;}
                string[] colors=value.Split('|');Color bg,overlay,title,symbol,line;
                if(!pet&&colors.Length==5&&TryColor(colors[0],out bg)&&TryColor(colors[1],out overlay)&&TryColor(colors[2],out title)&&TryColor(colors[3],out symbol)&&TryColor(colors[4],out line)){
                    caption.BackColor=bg;ink=title;edge=line;
                    foreach(var button in buttons){button.BackColor=overlay;button.Ink=symbol;button.Invalidate();}
                    caption.Invalidate();
                }
            };
            await core.AddScriptToExecuteOnDocumentCreatedAsync(@"if(top===self)document.addEventListener('DOMContentLoaded',()=>{
 const root=document.documentElement,dp=new URLSearchParams(location.search).get('petPanel');
 if(dp){document.addEventListener('mousedown',e=>{if(e.button===0&&e.target.closest('.native-pet-picker header,.pet-center>.cq-heading')&&!e.target.closest('button,input'))chrome.webview.postMessage('drag')});return}
 const probe=document.createElement('i');probe.hidden=true;document.body.append(probe);
 function color(name,fallback){probe.style.color='var('+name+','+fallback+')';const parts=getComputedStyle(probe).color.match(/\d+(\.\d+)?/g);return '#'+parts.slice(0,3).map(n=>Math.round(Number(n)).toString(16).padStart(2,'0')).join('')}
 function sync(){const d=root.dataset.theme;if(d==='daybreak'||!d){chrome.webview.postMessage('#f3f5f8|#eceef3|#3c3f47|#191d27|#dfe2e6');return}chrome.webview.postMessage([color('--bg-2','#f3f5f8'),color('--bg','#eceef3'),color('--muted','#3c3f47'),color('--ink','#191d27'),color('--line','#dcdfe4')].join('|'))}
 new MutationObserver(sync).observe(root,{attributes:true,attributeFilter:['data-theme']});sync()
})");
            core.NavigationCompleted+=delegate(object s,CoreWebView2NavigationCompletedEventArgs e){
                if(ready)return;if(!e.IsSuccess){Close();return;}
                ready=true;using(var ev=EventWaitHandle.OpenExisting(signal))ev.Set();
            };
            core.Navigate(address.AbsoluteUri);
        }catch{Environment.ExitCode=2;Close();}
    }
    protected override void Dispose(bool disposing){if(disposing&&portrait!=null)portrait.Dispose();base.Dispose(disposing);}
}
internal static class Program {
    [STAThread] static int Main(string[] args){
        Uri uri;int width,height;
        if(args.Length!=4||!Uri.TryCreate(args[0],UriKind.Absolute,out uri)||uri.Scheme!="http"||uri.Host!="127.0.0.1"||!String.IsNullOrEmpty(uri.UserInfo)||!Int32.TryParse(args[1],out width)||!Int32.TryParse(args[2],out height)||width<150||height<150||width>8192||height>8192||!System.Text.RegularExpressions.Regex.IsMatch(args[3],@"^[a-f0-9]{32}$"))return 2;
        try{Native.SetProcessDpiAwarenessContext((IntPtr)(-4));}catch{}
        Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new Workbench(uri,@"Local\SaltStudioHost-"+args[3],width,height));return Environment.ExitCode;
    }
}
