import { mount } from "svelte";
import App from "./shell/App.svelte";
import Home from "./shell/Home.svelte";
import "./styles/app.css";

mount(location.hash === "#home" ? Home : App, { target: document.body });
